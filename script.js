/* =========================================================
   Говорящая клавиатура и рисовалка
   - цифры и буквы: русские и узбекские;
   - цифры можно читать по одной (1 · 2 · 3) или числом (123);
   - озвучку можно выключить;
   - рисовалка: цвет, толщина, ластик, очистка, сохранение,
     режим «во весь экран».
   ========================================================= */

'use strict';

(function () {
    // ----------------------------- константы -----------------------------

    const DIGIT_KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '0'];

    const LETTERS_RU = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'.split('');
    // Узбекский латинский алфавит (без редко используемого ʼ)
    const LETTERS_UZ = [
        'A', 'B', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L', 'M', 'N',
        'O', 'P', 'Q', 'R', 'S', 'T', 'U', 'V', 'X', 'Y', 'Z',
        "O'", "G'", 'SH', 'CH', 'NG'
    ];
    const LETTERS_BY_LANG = { ru: LETTERS_RU, uz: LETTERS_UZ };

    const RU_UNITS = ['ноль', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'];
    const RU_TEENS = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать',
        'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
    const RU_TENS = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят',
        'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    const RU_HUNDREDS = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот',
        'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];

    const UZ_UNITS = ['nol', 'bir', 'ikki', 'uch', "to'rt", 'besh', 'olti', 'yetti', 'sakkiz', "to'qqiz"];
    const UZ_TENS = ['', "o'n", 'yigirma', "o'ttiz", 'qirq', 'ellik', 'oltmish', 'yetmish', 'sakson', "to'qson"];

    const KEY_COLORS = [
        '#ff6b9d', '#ff9f43', '#26de81', '#45aaf2', '#6c5ce7',
        '#e74c3c', '#00b894', '#a55eea', '#fd9644', '#3b82f6'
    ];
    const DRAW_COLORS = [
        '#e74c3c', '#ff9f43', '#ffd32a', '#26de81', '#00b894',
        '#45aaf2', '#6c5ce7', '#a55eea', '#ff6b9d', '#2d2a4a'
    ];
    const BRUSH_SIZES = [6, 12, 22];

    const MAX_LENGTH = 120;
    const STORAGE_VOICE = 'kidsSpeakDraw.voice';
    const STORAGE_LANG = 'kidsSpeakDraw.lang';

    // ----------------------------- элементы ------------------------------

    const $ = (id) => document.getElementById(id);

    const display = $('display');
    const displayText = $('displayText');
    const keyboard = $('keyboard');
    const voiceToggle = $('voiceToggle');

    const tabButtons = Array.from(document.querySelectorAll('[data-tab]'));
    const panels = { keyboard: $('panelKeyboard'), draw: $('panelDraw') };
    const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));
    const langButtons = Array.from(document.querySelectorAll('[data-lang]'));
    const digitModeButtons = Array.from(document.querySelectorAll('[data-digitmode]'));
    const digitModeSwitch = $('digitModeSwitch');

    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    const colorsEl = $('colors');
    const sizesEl = $('sizes');
    const colorInput = $('colorInput');
    const eraserBtn = $('eraserBtn');
    const clearDrawBtn = $('clearDraw');
    const saveDrawBtn = $('saveDraw');
    const fullscreenBtn = $('fullscreenDraw');

    // ----------------------------- состояние -----------------------------

    let lang = 'ru';          // 'ru' | 'uz'
    let kbMode = 'digits';    // 'digits' | 'letters'
    let digitMode = 'single'; // 'single' (1 · 2 · 3) | 'number' (123)
    let text = '';

    // ----------------------------- озвучка -------------------------------

    const synth = window.speechSynthesis;
    const speechSupported =
        !!synth && typeof window.SpeechSynthesisUtterance === 'function';

    let voices = [];
    let voiceEnabled = true;

    function loadVoices() {
        if (!synth) return;
        voices = synth.getVoices() || [];
    }

    if (speechSupported) {
        loadVoices();
        if (typeof synth.addEventListener === 'function') {
            synth.addEventListener('voiceschanged', loadVoices);
        }
        synth.onvoiceschanged = loadVoices;
    }

    function pickVoice(code) {
        if (!voices.length) return null;

        const normalized = (value) => (value || '').toLowerCase().replace('_', '-');
        const exact = code === 'uz' ? 'uz-uz' : 'ru-ru';
        const prefix = code === 'uz' ? 'uz' : 'ru';

        return voices.find((voice) => normalized(voice.lang) === exact) ||
            voices.find((voice) => normalized(voice.lang).indexOf(prefix) === 0) ||
            null;
    }

    function speak(value, forcedLang) {
        if (!speechSupported || !voiceEnabled) return;

        const str = String(value == null ? '' : value).trim();
        if (!str) return;

        const speechLang = forcedLang === 'ru' || forcedLang === 'uz' ? forcedLang : lang;

        try {
            synth.cancel();
        } catch (error) {
            /* некоторые браузеры кидают ошибку — не страшно */
        }

        const utterance = new SpeechSynthesisUtterance(str);
        const voice = pickVoice(speechLang);
        if (voice) utterance.voice = voice;

        utterance.lang = speechLang === 'uz' ? 'uz-UZ' : 'ru-RU';
        utterance.rate = 0.9;
        utterance.pitch = 1.05;
        utterance.volume = 1;

        try {
            synth.speak(utterance);
        } catch (error) {
            /* игнорируем */
        }
    }

    function readVoicePreference() {
        try {
            const saved = localStorage.getItem(STORAGE_VOICE);
            if (saved === '0') return false;
            if (saved === '1') return true;
        } catch (error) {
            /* localStorage может быть отключён */
        }
        return true;
    }

    function readLangPreference() {
        try {
            const saved = localStorage.getItem(STORAGE_LANG);
            if (saved === 'uz') return 'uz';
        } catch (error) {
            /* игнорируем */
        }
        return 'ru';
    }

    function updateVoiceUI() {
        voiceToggle.classList.toggle('is-off', !voiceEnabled);
        voiceToggle.setAttribute('aria-pressed', String(voiceEnabled));

        const icon = voiceToggle.querySelector('.voice-icon');
        const label = voiceToggle.querySelector('.voice-text');

        if (icon) icon.textContent = voiceEnabled ? '🔊' : '🔇';
        if (label) {
            label.textContent = voiceEnabled
                ? 'Озвучка включена'
                : 'Озвучка выключена';
        }
        voiceToggle.title = voiceEnabled
            ? 'Выключить озвучку'
            : 'Включить озвучку';
    }

    if (speechSupported) {
        voiceEnabled = readVoicePreference();
        updateVoiceUI();
    } else {
        voiceEnabled = false;
        voiceToggle.disabled = true;
        voiceToggle.classList.add('is-off');
        const label = voiceToggle.querySelector('.voice-text');
        if (label) label.textContent = 'Озвучка не поддерживается';
    }

    voiceToggle.addEventListener('click', function () {
        if (!speechSupported) return;

        voiceEnabled = !voiceEnabled;

        try {
            localStorage.setItem(STORAGE_VOICE, voiceEnabled ? '1' : '0');
        } catch (error) {
            /* игнорируем */
        }

        if (!voiceEnabled && synth) {
            try {
                synth.cancel();
            } catch (error) {
                /* игнорируем */
            }
        }

        updateVoiceUI();

        if (voiceEnabled) speak('Озвучка включена');
    });

    // ----------------------------- числа словами -------------------------

    function numberToWordsRu(n) {
        if (n < 10) return RU_UNITS[n];
        if (n < 20) return RU_TEENS[n - 10];
        if (n < 100) {
            const tens = Math.floor(n / 10);
            const rest = n % 10;
            return RU_TENS[tens] + (rest ? ' ' + RU_UNITS[rest] : '');
        }
        if (n < 1000) {
            const hundreds = Math.floor(n / 100);
            const rest = n % 100;
            return RU_HUNDREDS[hundreds] + (rest ? ' ' + numberToWordsRu(rest) : '');
        }
        return '';
    }

    function numberToWordsUz(n) {
        if (n < 10) return UZ_UNITS[n];
        if (n < 100) {
            const tens = Math.floor(n / 10);
            const rest = n % 10;
            return UZ_TENS[tens] + (rest ? ' ' + UZ_UNITS[rest] : '');
        }
        if (n < 1000) {
            const hundreds = Math.floor(n / 100);
            const rest = n % 100;
            const head = hundreds === 1 ? 'yuz' : UZ_UNITS[hundreds] + ' yuz';
            return head + (rest ? ' ' + numberToWordsUz(rest) : '');
        }
        return '';
    }

    function digitWord(key) {
        if (key === '10') return lang === 'uz' ? "o'n" : 'десять';

        const n = Number(key);
        if (!Number.isFinite(n)) return '';

        if (n < 10) {
            return lang === 'uz' ? UZ_UNITS[n] : RU_UNITS[n];
        }
        return lang === 'uz' ? numberToWordsUz(n) : numberToWordsRu(n);
    }

    function spokenNumber(value) {
        const digits = String(value).replace(/\D/g, '');
        if (!digits) return '';

        const n = Number(digits);
        if (!Number.isFinite(n)) return '';

        if (n > 999) {
            // больше сотен — читаем по цифрам, чтобы не путать
            return digits.split('').map(function (char) {
                return lang === 'uz' ? UZ_UNITS[Number(char)] : RU_UNITS[Number(char)];
            }).join(' ');
        }

        return lang === 'uz' ? numberToWordsUz(n) : numberToWordsRu(n);
    }

    // ----------------------------- текст на экране -----------------------

    function updateDisplay() {
        displayText.textContent = text;
        display.classList.toggle('is-empty', text.length === 0);
    }

    function appendLetter(char) {
        if (!char) return;
        if (text.length >= MAX_LENGTH) return;

        text += char;
        updateDisplay();

        // нижний регистр — чтобы iPhone не говорил «заглавная буква А»
        speak(char.toLowerCase());
    }

    function appendDigit(key) {
        if (key !== '10' && !/^[0-9]$/.test(key)) return;

        if (digitMode === 'single') {
            if (text.length >= MAX_LENGTH) return;

            text += key + ' ';
            updateDisplay();
            speak(digitWord(key));
            return;
        }

        // режим «число»: 1 → 12 → 123, без пробелов
        text += key;
        updateDisplay();
        speak(spokenNumber(text));
    }

    function backspace() {
        if (!text) return;

        if (kbMode === 'digits' && digitMode === 'single') {
            const tokens = text.trim().split(/\s+/).filter(Boolean);
            tokens.pop();
            text = tokens.length ? tokens.join(' ') + ' ' : '';
        } else {
            text = text.slice(0, -1);
        }

        updateDisplay();
    }

    function clearText() {
        text = '';
        updateDisplay();

        if (synth) {
            try {
                synth.cancel();
            } catch (error) {
                /* игнорируем */
            }
        }
    }

    function speakWholeText() {
        const value = text.trim();

        if (!value) {
            speak(lang === 'uz' ? 'Yozing' : 'Напиши что-нибудь');
            return;
        }

        if (kbMode === 'digits' && digitMode === 'number') {
            speak(spokenNumber(value));
            return;
        }

        speak(kbMode === 'letters' ? value.toLowerCase() : value);
    }

    // ----------------------------- клавиатура ----------------------------

    function isLightColor(hex) {
        const value = String(hex).replace('#', '');
        const full = value.length === 3
            ? value.split('').map((c) => c + c).join('')
            : value;

        const r = parseInt(full.slice(0, 2), 16);
        const g = parseInt(full.slice(2, 4), 16);
        const b = parseInt(full.slice(4, 6), 16);

        return (0.299 * r + 0.587 * g + 0.114 * b) > 168;
    }

    function buildKeyboard() {
        keyboard.innerHTML = '';

        const isLetters = kbMode === 'letters';
        keyboard.classList.toggle('mode-letters', isLetters);

        const keys = isLetters ? LETTERS_BY_LANG[lang] : DIGIT_KEYS;

        keys.forEach(function (key, index) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'key';
            button.dataset.key = key;
            button.textContent = key;

            const color = KEY_COLORS[index % KEY_COLORS.length];
            button.style.setProperty('--key-color', color);
            button.style.color = isLightColor(color) ? '#2d2a4a' : '#ffffff';

            if (!isLetters) {
                if (key === '0') button.classList.add('span-2');
                if (key === '10') button.classList.add('key-ten');
            }

            let label;
            if (!isLetters) {
                label = key === '10' ? 'Число 10' : 'Цифра ' + key;
            } else {
                label = lang === 'uz' ? 'Harf ' + key : 'Буква ' + key;
            }
            button.setAttribute('aria-label', label);

            keyboard.appendChild(button);
        });
    }

    function flashKey(char) {
        const button = Array.from(keyboard.querySelectorAll('.key')).find(
            (item) => item.dataset.key === char
        );
        if (!button) return;

        button.classList.add('is-pressed');
        window.setTimeout(function () {
            button.classList.remove('is-pressed');
        }, 130);
    }

    keyboard.addEventListener('click', function (event) {
        const button = event.target.closest('.key');
        if (!button) return;

        const char = button.dataset.key;

        if (kbMode === 'digits') {
            appendDigit(char);
        } else {
            appendLetter(char);
        }

        flashKey(char);
    });

    function updateModeUI() {
        modeButtons.forEach(function (button) {
            const active = button.dataset.mode === kbMode;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-selected', String(active));
        });

        langButtons.forEach(function (button) {
            const active = button.dataset.lang === lang;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-pressed', String(active));
        });

        digitModeButtons.forEach(function (button) {
            const active = button.dataset.digitmode === digitMode;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-selected', String(active));
        });

        if (digitModeSwitch) {
            digitModeSwitch.hidden = kbMode !== 'digits';
        }
    }

    modeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            kbMode = button.dataset.mode === 'letters' ? 'letters' : 'digits';
            clearText();
            buildKeyboard();
            updateModeUI();
            speak(kbMode === 'letters'
                ? (lang === 'uz' ? 'Harflar' : 'Буквы')
                : (lang === 'uz' ? 'Raqamlar' : 'Цифры'));
        });
    });

    langButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            const next = button.dataset.lang === 'uz' ? 'uz' : 'ru';
            if (next === lang) return;

            lang = next;

            try {
                localStorage.setItem(STORAGE_LANG, lang);
            } catch (error) {
                /* игнорируем */
            }

            clearText();
            buildKeyboard();
            updateModeUI();
            speak(lang === 'uz' ? "O'zbek tili" : 'Русский язык');
        });
    });

    digitModeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            const next = button.dataset.digitmode === 'number' ? 'number' : 'single';
            if (next === digitMode) return;

            digitMode = next;
            clearText();
            buildKeyboard();
            updateModeUI();
            speak(digitMode === 'number'
                ? (lang === 'uz' ? 'Son' : 'Число')
                : (lang === 'uz' ? 'Bittadan' : 'По одной'));
        });
    });

    document.querySelectorAll('[data-action]').forEach(function (button) {
        button.addEventListener('click', function () {
            const action = button.dataset.action;

            if (action === 'space') {
                if (kbMode === 'digits' && digitMode === 'number') return;
                appendLetter(' ');
            } else if (action === 'backspace') {
                backspace();
            } else if (action === 'speak') {
                speakWholeText();
            } else if (action === 'clear') {
                clearText();
            }
        });
    });

    // ----------------------------- вкладки -------------------------------

    let activeTab = 'keyboard';

    function switchTab(name, updateHash) {
        activeTab = name;

        tabButtons.forEach(function (button) {
            const active = button.dataset.tab === name;
            button.classList.toggle('is-active', active);
            button.setAttribute('aria-selected', String(active));
        });

        Object.keys(panels).forEach(function (key) {
            const panel = panels[key];
            const active = key === name;
            panel.hidden = !active;
            panel.classList.toggle('is-active', active);
        });

        if (name === 'draw') {
            window.requestAnimationFrame(resizeCanvas);
        } else if (isFullscreen()) {
            setFullscreen(false);
        }

        if (updateHash !== false && window.history && history.replaceState) {
            try {
                history.replaceState(null, '', '#' + name);
            } catch (error) {
                /* file:// может не разрешать — не страшно */
            }
        }
    }

    tabButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            switchTab(button.dataset.tab);
        });
    });

    // ----------------------------- обычная клавиатура --------------------

    document.addEventListener('keydown', function (event) {
        if (event.key === 'Escape' && isFullscreen()) {
            setFullscreen(false);
            return;
        }

        if (activeTab !== 'keyboard') return;
        if (event.ctrlKey || event.metaKey || event.altKey) return;

        const element = document.activeElement;
        if (
            element &&
            (element.tagName === 'INPUT' ||
                element.tagName === 'TEXTAREA' ||
                element.isContentEditable)
        ) {
            return;
        }

        if (event.key === 'Backspace') {
            event.preventDefault();
            backspace();
            return;
        }

        if (event.key === 'Enter') {
            event.preventDefault();
            speakWholeText();
            return;
        }

        if (event.key === ' ') {
            if (kbMode === 'digits' && digitMode === 'number') return;
            event.preventDefault();
            appendLetter(' ');
            return;
        }

        if (event.key.length !== 1) return;

        if (kbMode === 'digits') {
            if (/^[0-9]$/.test(event.key)) {
                event.preventDefault();
                appendDigit(event.key);
                flashKey(event.key);
            }
            return;
        }

        if (lang === 'ru') {
            if (/^[а-яё]$/i.test(event.key)) {
                event.preventDefault();
                const char = event.key.toUpperCase();
                appendLetter(char);
                flashKey(char);
            }
            return;
        }

        if (/^[a-z]$/i.test(event.key)) {
            event.preventDefault();
            const char = event.key.toUpperCase();
            appendLetter(char);
            flashKey(char);
        }
    });

    // ----------------------------- рисовалка -----------------------------

    let strokes = [];
    let currentStroke = null;
    let isDrawing = false;
    let brushSize = BRUSH_SIZES[1];
    let activeColor = DRAW_COLORS[0];
    let eraser = false;
    let dpr = 1;

    // палитра
    DRAW_COLORS.forEach(function (color, index) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'swatch' + (index === 0 ? ' is-active' : '');
        button.style.background = color;
        button.dataset.color = color;
        button.setAttribute('aria-label', 'Цвет ' + color);
        colorsEl.appendChild(button);
    });

    // толщина кисти
    BRUSH_SIZES.forEach(function (size) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'size-btn' + (size === brushSize ? ' is-active' : '');
        button.dataset.size = String(size);
        button.setAttribute('aria-label', 'Толщина ' + size);

        const dot = document.createElement('span');
        dot.className = 'size-dot';
        const dotSize = 6 + Math.round((size / BRUSH_SIZES[BRUSH_SIZES.length - 1]) * 16);
        dot.style.width = dotSize + 'px';
        dot.style.height = dotSize + 'px';

        button.appendChild(dot);
        sizesEl.appendChild(button);
    });

    function updateTools() {
        Array.from(colorsEl.children).forEach(function (button) {
            const active = !eraser && button.dataset.color === activeColor;
            button.classList.toggle('is-active', active);
        });

        Array.from(sizesEl.children).forEach(function (button) {
            button.classList.toggle('is-active', Number(button.dataset.size) === brushSize);
        });

        eraserBtn.classList.toggle('is-active', eraser);
        eraserBtn.setAttribute('aria-pressed', String(eraser));
    }

    function setColor(color) {
        activeColor = color;
        eraser = false;
        colorInput.value = color;
        updateTools();
    }

    colorsEl.addEventListener('click', function (event) {
        const button = event.target.closest('.swatch');
        if (button) setColor(button.dataset.color);
    });

    sizesEl.addEventListener('click', function (event) {
        const button = event.target.closest('.size-btn');
        if (!button) return;

        brushSize = Number(button.dataset.size);
        updateTools();
    });

    colorInput.addEventListener('input', function () {
        setColor(colorInput.value);
    });

    eraserBtn.addEventListener('click', function () {
        eraser = !eraser;
        updateTools();
    });

    clearDrawBtn.addEventListener('click', function () {
        strokes = [];
        currentStroke = null;
        isDrawing = false;
        ctx.clearRect(0, 0, canvas.width, canvas.height);
    });

    saveDrawBtn.addEventListener('click', saveDrawing);

    function isFullscreen() {
        return panels.draw.classList.contains('is-fullscreen');
    }

    function setFullscreen(on) {
        const enabled = Boolean(on);

        panels.draw.classList.toggle('is-fullscreen', enabled);
        document.body.classList.toggle('draw-fullscreen', enabled);

        if (fullscreenBtn) {
            fullscreenBtn.setAttribute('aria-pressed', String(enabled));
            fullscreenBtn.innerHTML = enabled
                ? '<span aria-hidden="true">✕</span> Выйти'
                : '<span aria-hidden="true">⛶</span> Во весь экран';
        }

        window.requestAnimationFrame(resizeCanvas);
        window.setTimeout(resizeCanvas, 260);
    }

    if (fullscreenBtn) {
        fullscreenBtn.addEventListener('click', function () {
            setFullscreen(!isFullscreen());
        });
    }

    function resizeCanvas() {
        const rect = canvas.getBoundingClientRect();
        if (rect.width < 2 || rect.height < 2) return;

        dpr = Math.min(window.devicePixelRatio || 1, 2);

        const width = Math.round(rect.width * dpr);
        const height = Math.round(rect.height * dpr);

        if (canvas.width === width && canvas.height === height) return;

        canvas.width = width;
        canvas.height = height;
        renderAll();
    }

    if ('ResizeObserver' in window) {
        new ResizeObserver(function () {
            window.requestAnimationFrame(resizeCanvas);
        }).observe(canvas);
    } else {
        window.addEventListener('resize', function () {
            window.requestAnimationFrame(resizeCanvas);
        });
    }

    window.addEventListener('orientationchange', function () {
        window.setTimeout(resizeCanvas, 200);
    });

    function applyStrokeStyle(stroke) {
        ctx.globalCompositeOperation = stroke.erase ? 'destination-out' : 'source-over';
        ctx.lineWidth = Math.max(1, stroke.size * dpr);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.strokeStyle = stroke.color;
        ctx.fillStyle = stroke.color;
    }

    function renderStroke(stroke) {
        const width = canvas.width;
        const height = canvas.height;
        if (!width || !height || !stroke.points.length) return;

        applyStrokeStyle(stroke);

        if (stroke.points.length === 1) {
            const point = stroke.points[0];
            ctx.beginPath();
            ctx.arc(
                point.x * width,
                point.y * height,
                Math.max(0.5, (stroke.size * dpr) / 2),
                0,
                Math.PI * 2
            );
            ctx.fill();
            return;
        }

        ctx.beginPath();
        ctx.moveTo(stroke.points[0].x * width, stroke.points[0].y * height);

        for (let i = 1; i < stroke.points.length; i += 1) {
            ctx.lineTo(stroke.points[i].x * width, stroke.points[i].y * height);
        }

        ctx.stroke();
    }

    function renderAll() {
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, canvas.width, canvas.height);

        strokes.forEach(renderStroke);

        ctx.globalCompositeOperation = 'source-over';
    }

    function paintSegment(stroke, from, to) {
        applyStrokeStyle(stroke);
        ctx.beginPath();
        ctx.moveTo(from.x * canvas.width, from.y * canvas.height);
        ctx.lineTo(to.x * canvas.width, to.y * canvas.height);
        ctx.stroke();
    }

    function pointFromEvent(event) {
        const rect = canvas.getBoundingClientRect();
        if (!rect.width || !rect.height) return { x: 0, y: 0 };

        const x = (event.clientX - rect.left) / rect.width;
        const y = (event.clientY - rect.top) / rect.height;

        return {
            x: Math.min(1, Math.max(0, x)),
            y: Math.min(1, Math.max(0, y))
        };
    }

    canvas.addEventListener('pointerdown', function (event) {
        if (event.pointerType === 'mouse' && event.button !== 0) return;
        if (!canvas.width) resizeCanvas();

        event.preventDefault();

        try {
            canvas.setPointerCapture(event.pointerId);
        } catch (error) {
            /* игнорируем */
        }

        const point = pointFromEvent(event);

        currentStroke = {
            points: [point],
            color: activeColor,
            size: brushSize,
            erase: eraser
        };

        strokes.push(currentStroke);
        isDrawing = true;
        renderStroke(currentStroke);
    });

    canvas.addEventListener('pointermove', function (event) {
        if (!isDrawing || !currentStroke) return;

        event.preventDefault();

        let events = typeof event.getCoalescedEvents === 'function'
            ? event.getCoalescedEvents()
            : [event];

        if (!events || events.length === 0) {
            events = [event];
        }

        events.forEach(function (sample) {
            const point = pointFromEvent(sample);
            const last = currentStroke.points[currentStroke.points.length - 1];

            const dx = (point.x - last.x) * canvas.width;
            const dy = (point.y - last.y) * canvas.height;

            if (Math.hypot(dx, dy) < 0.9) return;

            currentStroke.points.push(point);
            paintSegment(currentStroke, last, point);
        });
    });

    function finishStroke(event) {
        if (!isDrawing) return;

        isDrawing = false;
        currentStroke = null;
        ctx.globalCompositeOperation = 'source-over';

        if (event && event.pointerId != null) {
            try {
                canvas.releasePointerCapture(event.pointerId);
            } catch (error) {
                /* игнорируем */
            }
        }
    }

    canvas.addEventListener('pointerup', finishStroke);
    canvas.addEventListener('pointercancel', finishStroke);
    canvas.addEventListener('pointerleave', function (event) {
        if (event.pointerType === 'mouse') finishStroke(event);
    });

    function saveDrawing() {
        if (!canvas.width || !canvas.height) return;

        const temp = document.createElement('canvas');
        temp.width = canvas.width;
        temp.height = canvas.height;

        const tempCtx = temp.getContext('2d');
        tempCtx.fillStyle = '#ffffff';
        tempCtx.fillRect(0, 0, temp.width, temp.height);
        tempCtx.drawImage(canvas, 0, 0);

        function download(url) {
            const link = document.createElement('a');
            link.href = url;
            link.download = 'рисунок.png';
            document.body.appendChild(link);
            link.click();
            link.remove();
        }

        if (typeof temp.toBlob === 'function') {
            temp.toBlob(function (blob) {
                if (!blob) return;
                const url = URL.createObjectURL(blob);
                download(url);
                window.setTimeout(function () {
                    URL.revokeObjectURL(url);
                }, 1500);
            }, 'image/png');
        } else {
            download(temp.toDataURL('image/png'));
        }
    }

    // ----------------------------- запуск --------------------------------

    function init() {
        lang = readLangPreference();

        buildKeyboard();
        updateDisplay();
        updateTools();
        updateModeUI();

        if (window.location.hash === '#draw') {
            switchTab('draw', false);
        }

        window.requestAnimationFrame(function () {
            resizeCanvas();
        });
    }

    init();

    // iOS Safari: не даём странице «приближаться» щипком
    ['gesturestart', 'gesturechange', 'gestureend'].forEach(function (name) {
        document.addEventListener(name, function (event) {
            event.preventDefault();
        }, { passive: false });
    });

    // ----------------------------- PWA / офлайн ---------------------------

    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function () {
                /* вложенная папка или file:// — просто работаем без офлайна */
            });
        });
    }
})();
