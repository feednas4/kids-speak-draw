/* =========================================================
   Говорящая клавиатура и рисовалка
   - нажал цифру/букву -> приложение говорит её вслух;
   - озвучку можно выключить;
   - отдельная рисовалка: цвет, толщина, ластик, очистка, сохранение.
   ========================================================= */

'use strict';

(function () {
    // ----------------------------- константы -----------------------------

    const DIGITS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
    const LETTERS = 'АБВГДЕЁЖЗИЙКЛМНОПРСТУФХЦЧШЩЪЫЬЭЮЯ'.split('');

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

    // ----------------------------- элементы ------------------------------

    const $ = (id) => document.getElementById(id);

    const display = $('display');
    const displayText = $('displayText');
    const keyboard = $('keyboard');
    const voiceToggle = $('voiceToggle');

    const tabButtons = Array.from(document.querySelectorAll('[data-tab]'));
    const panels = { keyboard: $('panelKeyboard'), draw: $('panelDraw') };
    const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));

    const canvas = $('canvas');
    const ctx = canvas.getContext('2d');
    const colorsEl = $('colors');
    const sizesEl = $('sizes');
    const colorInput = $('colorInput');
    const eraserBtn = $('eraserBtn');
    const clearDrawBtn = $('clearDraw');
    const saveDrawBtn = $('saveDraw');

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

    function pickRussianVoice() {
        if (!voices.length) return null;

        const normalized = (lang) => (lang || '').toLowerCase().replace('_', '-');
        const exact = voices.find((voice) => normalized(voice.lang) === 'ru-ru');
        if (exact) return exact;

        return voices.find((voice) => normalized(voice.lang).indexOf('ru') === 0) || null;
    }

    function speak(text) {
        if (!speechSupported || !voiceEnabled) return;

        const value = String(text == null ? '' : text).trim();
        if (!value) return;

        try {
            synth.cancel();
        } catch (error) {
            /* некоторые браузеры кидают ошибку — не страшно */
        }

        const utterance = new SpeechSynthesisUtterance(value);
        const voice = pickRussianVoice();
        if (voice) utterance.voice = voice;
        utterance.lang = 'ru-RU';
        utterance.rate = 0.92;
        utterance.pitch = 1.1;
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

    function updateVoiceUI() {
        voiceToggle.classList.toggle('is-off', !voiceEnabled);
        voiceToggle.setAttribute('aria-pressed', String(voiceEnabled));

        const icon = voiceToggle.querySelector('.voice-icon');
        const text = voiceToggle.querySelector('.voice-text');

        if (icon) icon.textContent = voiceEnabled ? '🔊' : '🔇';
        if (text) {
            text.textContent = voiceEnabled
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
        const text = voiceToggle.querySelector('.voice-text');
        if (text) text.textContent = 'Озвучка не поддерживается';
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

    // ----------------------------- текст на экране -----------------------

    let text = '';

    function updateDisplay() {
        displayText.textContent = text;
        display.classList.toggle('is-empty', text.length === 0);
    }

    function appendChar(char) {
        if (!char) return;
        if (text.length === 0 && char === ' ') return;
        if (text.length >= MAX_LENGTH) return;

        text += char;
        updateDisplay();

        if (char.trim()) speak(char);
    }

    function backspace() {
        if (!text) return;
        text = text.slice(0, -1);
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
        if (!text.trim()) {
            speak('Напиши что-нибудь');
            return;
        }
        speak(text);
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

    function buildKeyboard(mode) {
        keyboard.innerHTML = '';
        keyboard.classList.toggle('mode-letters', mode === 'letters');

        const keys = mode === 'digits' ? DIGITS : LETTERS;

        keys.forEach(function (key, index) {
            const button = document.createElement('button');
            button.type = 'button';
            button.className = 'key';
            button.dataset.key = key;
            button.textContent = key;

            const color = KEY_COLORS[index % KEY_COLORS.length];
            button.style.setProperty('--key-color', color);
            button.style.color = isLightColor(color) ? '#2d2a4a' : '#ffffff';

            if (key === '0') button.classList.add('wide');

            button.setAttribute(
                'aria-label',
                mode === 'digits' ? 'Цифра ' + key : 'Буква ' + key
            );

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
        appendChar(char);
        flashKey(char);
    });

    modeButtons.forEach(function (button) {
        button.addEventListener('click', function () {
            const mode = button.dataset.mode;

            modeButtons.forEach(function (item) {
                const active = item === button;
                item.classList.toggle('is-active', active);
                item.setAttribute('aria-selected', String(active));
            });

            buildKeyboard(mode);
            speak(mode === 'digits' ? 'Цифры' : 'Буквы');
        });
    });

    document.querySelectorAll('[data-action]').forEach(function (button) {
        button.addEventListener('click', function () {
            const action = button.dataset.action;

            if (action === 'space') appendChar(' ');
            else if (action === 'backspace') backspace();
            else if (action === 'speak') speakWholeText();
            else if (action === 'clear') clearText();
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
            event.preventDefault();
            appendChar(' ');
            return;
        }

        if (event.key.length === 1) {
            let char = event.key;
            if (/[а-яё]/i.test(char)) char = char.toUpperCase();

            if (/^[0-9]$/.test(char) || /^[А-ЯЁ]$/.test(char)) {
                event.preventDefault();
                appendChar(char);
                flashKey(char);
            }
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
        buildKeyboard('digits');
        updateDisplay();
        updateTools();

        if (window.location.hash === '#draw') {
            switchTab('draw', false);
        }

        window.requestAnimationFrame(function () {
            resizeCanvas();
        });
    }

    init();

    // ----------------------------- PWA / офлайн ---------------------------

    if ('serviceWorker' in navigator && /^https?:$/.test(window.location.protocol)) {
        window.addEventListener('load', function () {
            navigator.serviceWorker.register('sw.js').catch(function () {
                /* вложенная папка или file:// — просто работаем без офлайна */
            });
        });
    }
})();
