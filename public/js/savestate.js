// Save states para gbajs.
//
// El gbajs original trae freeze()/defrost() incompletos: el renderizador no guarda nada, io.defrost llama
// a store16 con un solo argumento y la CPU no recuerda su modo ARM/Thumb. Las ideas de qué estado hay que
// guardar vienen del fork vendido en react-gbajs (MIT, https://github.com/macabeus/react-gbajs, sobre gbajs de
// Jeffrey Pfau, BSD-2). Esta es una implementación propia: restaura EN SITIO (los objetos conservan su identidad,
// p. ej. passthroughColors sigue apuntando a los mismos arrays que colors) y todo el estado se puede clonar.
//
// Uso:  const s = gba.saveState();        // objeto clonable (IndexedDB, postMessage...)
//       gba.setRom(rom); gba.loadState(s); // la misma ROM, recién reiniciada
(function () {
	var isPrim = function (v) {
		return v === null || typeof v === 'number' || typeof v === 'string' || typeof v === 'boolean' || typeof v === 'undefined';
	};
	var prims = function (o) {
		var r = {};
		Object.keys(o).forEach(function (k) { if (isPrim(o[k])) r[k] = o[k]; });
		return r;
	};
	var plain = function (v) { return JSON.parse(JSON.stringify(v)); };

	// ---- Memoria de vídeo
	GameBoyAdvanceVRAM.prototype.freeze = function () {
		return { buffer: this.buffer.slice() };
	};
	GameBoyAdvanceVRAM.prototype.defrost = function (f) {
		this.buffer.set(f.buffer);
	};

	GameBoyAdvanceOAM.prototype.freeze = function () {
		return { buffer: this.buffer.slice() };
	};
	GameBoyAdvanceOAM.prototype.defrost = function (f) {
		// overwrite() reescribe palabra a palabra, así objs[] y scalerot[] se reconstruyen solos.
		this.overwrite(f.buffer);
	};

	GameBoyAdvancePalette.prototype.freeze = function () {
		var raw = new Uint16Array(512);
		for (var i = 0; i < 256; ++i) {
			raw[i] = this.colors[0][i] || 0;
			raw[256 + i] = this.colors[1][i] || 0;
		}
		var special = [];
		for (var l = 0; l < 6; ++l) {
			special.push(this.passthroughColors[l] === this.adjustedColors[l == 4 ? 1 : 0]);
		}
		return {
			raw: raw,
			special: special,
			dark: this.adjustColor === this.adjustColorDark,
			blendY: this.blendY
		};
	};
	GameBoyAdvancePalette.prototype.defrost = function (f) {
		this.blendY = f.blendY;
		this.adjustColor = f.dark ? this.adjustColorDark : this.adjustColorBright;
		this.overwrite(f.raw); // recalcula adjustedColors con el modo y el brillo restaurados
		for (var l = 0; l < 6; ++l) {
			if (f.special[l]) {
				this.makeSpecialPalette(l);
			} else {
				this.makeNormalPalette(l);
			}
		}
	};

	// ---- Renderizador
	GameBoyAdvanceSoftwareRenderer.prototype.freeze = function () {
		return {
			primitives: prims(this),
			palette: this.palette.freeze(),
			vram: this.vram.freeze(),
			oam: this.oam.freeze(),
			windows: plain(this.windows),
			target1: plain(this.target1),
			target2: plain(this.target2),
			bg: this.bg.map(prims),
			objLayers: this.objLayers.map(prims),
			objwinLayer: prims(this.objwinLayer)
		};
	};
	GameBoyAdvanceSoftwareRenderer.prototype.defrost = function (f) {
		var self = this;
		Object.assign(this, f.primitives);
		this.palette.defrost(f.palette);
		this.vram.defrost(f.vram);
		this.oam.defrost(f.oam);
		this.windows = f.windows;
		this.target1 = f.target1;
		this.target2 = f.target2;
		this.bg.forEach(function (b, i) {
			Object.assign(b, f.bg[i]);
			b.drawScanline = self.drawScanlineBGMode0;
		});
		this.objLayers.forEach(function (o, i) { Object.assign(o, f.objLayers[i]); });
		Object.assign(this.objwinLayer, f.objwinLayer);
		// elige drawScanline de BG2/BG3 según el modo y reordena las capas por prioridad
		this.resetLayers();
	};

	// ---- Registros de E/S y modo de la CPU
	GameBoyAdvanceIO.prototype.freeze = function () {
		return { registers: this.registers.slice(), cpuExecMode: this.cpu.execMode };
	};
	GameBoyAdvanceIO.prototype.defrost = function (f) {
		this.registers.set(f.registers);
		this.cpu.switchExecMode(f.cpuExecMode);
		this.replayAudioRegisters();
	};

	// El audio no guarda sus canales: se reconstruyen releyendo los registros de sonido ya restaurados.
	// Se quitan los bits de "disparo" (reiniciar nota / vaciar FIFO) para no provocar ruidos al cargar.
	GameBoyAdvanceIO.prototype.replayAudioRegisters = function () {
		var self = this;
		var list = [
			['SOUNDCNT_X', 0xFFFF], // primero: activa o desactiva todo el sistema de audio
			['SOUNDCNT_LO', 0xFFFF], ['SOUNDCNT_HI', ~0x8800 & 0xFFFF], ['SOUNDBIAS', 0xFFFF],
			['SOUND1CNT_LO', 0xFFFF], ['SOUND1CNT_HI', 0xFFFF], ['SOUND1CNT_X', 0x7FFF],
			['SOUND2CNT_LO', 0xFFFF], ['SOUND2CNT_HI', 0x7FFF],
			['SOUND3CNT_LO', 0xFFFF], ['SOUND3CNT_HI', 0xFFFF], ['SOUND3CNT_X', 0x7FFF],
			['SOUND4CNT_LO', 0xFFFF], ['SOUND4CNT_HI', 0x7FFF]
		];
		list.forEach(function (e) {
			var off = self[e[0]];
			if (typeof off !== 'number') return;
			try {
				self.store16(off, self.registers[off >> 1] & e[1]);
			} catch (err) { /* un registro de audio que no se pueda releer no debe impedir cargar */ }
		});
	};

	// ---- RAM de trabajo
	GameBoyAdvanceMMU.prototype.freeze = function () {
		return {
			ram: new Uint16Array(this.memory[this.REGION_WORKING_RAM].buffer).slice(),
			iram: new Uint16Array(this.memory[this.REGION_WORKING_IRAM].buffer).slice()
		};
	};
	GameBoyAdvanceMMU.prototype.defrost = function (f) {
		// replaceData además invalida la caché de instrucciones decodificadas de esa región
		this.memory[this.REGION_WORKING_RAM].replaceData(f.ram.slice().buffer);
		this.memory[this.REGION_WORKING_IRAM].replaceData(f.iram.slice().buffer);
	};

	// ---- API pública
	var VERSION = 1;

	// Devuelve una copia profunda: gbajs devuelve referencias vivas en irq (dma, timers), así que se clona.
	GameBoyAdvance.prototype.saveState = function () {
		if (!this.rom) throw new Error('No hay ROM cargada');
		return { version: VERSION, romCode: this.rom.code, state: structuredClone(this.freeze()) };
	};

	// La ROM debe ser la misma y estar recién cargada con setRom() (eso reinicia todo lo que no se guarda).
	GameBoyAdvance.prototype.loadState = function (snapshot) {
		if (!snapshot || snapshot.version !== VERSION) throw new Error('Estado incompatible');
		if (!this.rom || snapshot.romCode !== this.rom.code) throw new Error('El estado es de otro juego');
		this.defrost(structuredClone(snapshot.state));
		this.audio.pause(!!this.paused);
	};
})();
