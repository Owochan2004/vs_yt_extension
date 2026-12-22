(function () {
    if (window.__YT_BG_ACTIVE__) return;
    window.__YT_BG_ACTIVE__ = true;

    const WS_URL = 'ws://localhost:9999';
    let ws, pc, video;
    let candidateQueue = [];
    
    // Variables de audio y visualizador
    let audioCtx, analyser, dataArray;
    let canvas, ctx;
    let isDrawing = false;

    // Extractor de color
    const colorCanvas = document.createElement('canvas');
    colorCanvas.width = 1;
    colorCanvas.height = 1;
    const colorCtx = colorCanvas.getContext('2d', { willReadFrequently: true });
    let neonColor = { r: 0, g: 255, b: 200 };

    // Control de ritmo
    let lastBass = 0;
    let kickCooldown = 0;
    let shakeOffset = 0;

    // Cache de archivos abiertos del Explorer
    let cachedOpenRows = [];
    let lastDomScan = 0;

    // Observer para la terminal activa
    let terminalResizeObserver = null;
    let lastTermCheck = 0;

    function injectCustomStyles() {
        if (document.getElementById('yt-custom-styles-fix')) return;
        const style = document.createElement('style');
        style.id = 'yt-custom-styles-fix';
        style.innerHTML = `
            /* ======================================================== */
            /* 1. MÁXIMA LEGIBILIDAD DEL CÓDIGO (TIPO SUBTÍTULO CINE)    */
            /* ======================================================== */
            .monaco-editor .view-lines {
                font-weight: 500 !important;
                text-shadow: 
                    0 1px 2px rgba(0, 0, 0, 0.95),
                    0 0 2px #000,
                    -1px 0 1px #000,
                     1px 0 1px #000 !important;
            }

            .monaco-editor .overflow-guard {
                background-color: rgba(12, 12, 16, 0.28) !important;
            }

            /* 2. TEXTO DE LA TERMINAL */
            .xterm-rows {
                font-weight: 600 !important;
                text-shadow: 
                    -1px -1px 0 #000,  
                     1px -1px 0 #000,
                    -1px  1px 0 #000,
                     1px  1px 0 #000,
                     0 0 3px #000,
                     0 2px 4px rgba(0, 0, 0, 0.95) !important;
            }

            /* 3. ELIMINAR LA FRANJA NEGRA DE LA LÍNEA DEL CURSOR */
            .monaco-editor .current-line,
            .monaco-editor .view-overlays .current-line,
            .monaco-editor .current-line-margin {
                background: transparent !important;
                background-color: transparent !important;
                border: none !important;
            }

            /* 4. CURSOR GRUESO CON RESPLANDOR NEÓN */
            .monaco-editor .cursor {
                width: 3.5px !important;
                background-color: var(--yt-sel-border, #ffffff) !important;
                box-shadow: 0 0 8px var(--yt-sel-border, rgba(255, 255, 255, 0.7)) !important;
                border-radius: 2px !important;
            }

            /* 5. SELECCIÓN CON MOUSE (EDITOR) */
            .monaco-editor .selected-text,
            .monaco-editor .focused .selected-text {
                background-color: var(--yt-sel-bg, rgba(255, 255, 255, 0.35)) !important;
                outline: 1.5px solid var(--yt-sel-border, #ffffff) !important;
                outline-offset: -1px;
                box-shadow: 0 0 8px var(--yt-sel-border, rgba(255, 255, 255, 0.6)) !important;
                border-radius: 2px !important;
            }

            .monaco-editor .selectionHighlight {
                background-color: var(--yt-sel-bg, rgba(255, 255, 255, 0.20)) !important;
                outline: 1px dashed var(--yt-sel-border, rgba(255, 255, 255, 0.5)) !important;
            }

            /* 6. COINCIDENCIAS DE CTRL + F EN EL CÓDIGO */
            .monaco-editor .findMatch,
            .monaco-editor .currentFindMatch {
                background-color: var(--yt-sel-bg, rgba(255, 255, 255, 0.38)) !important;
                outline: 1.5px solid var(--yt-sel-border, #ffffff) !important;
                outline-offset: -1px;
                box-shadow: 0 0 10px var(--yt-sel-border, rgba(255, 255, 255, 0.8)) !important;
                border-radius: 2px !important;
            }

            .monaco-editor .findMatchHighlight {
                background-color: var(--yt-sel-bg, rgba(255, 255, 255, 0.18)) !important;
                outline: 1px dashed var(--yt-sel-border, rgba(255, 255, 255, 0.6)) !important;
                border-radius: 2px !important;
            }

            /* 7. DENTRO DE LA CAJA DE BÚSQUEDA CTRL + F (INPUT) */
            .find-widget .monaco-inputbox input::selection,
            .find-widget .monaco-inputbox textarea::selection,
            .find-widget input::selection,
            .find-widget textarea::selection {
                background-color: var(--yt-sel-border, rgba(255, 255, 255, 0.55)) !important;
                color: #ffffff !important;
                text-shadow: 0 0 8px var(--yt-sel-border, #ffffff), 0 0 2px #fff !important;
            }

            .find-widget .monaco-inputbox.synthetic-focus,
            .find-widget .monaco-inputbox:focus-within {
                outline: 1.5px solid var(--yt-sel-border, #ffffff) !important;
                outline-offset: -1px !important;
                box-shadow: 0 0 10px var(--yt-sel-border, rgba(255, 255, 255, 0.7)) !important;
            }

            .find-widget .monaco-inputbox {
                background-color: rgba(18, 18, 18, 0.70) !important;
                border-radius: 3px !important;
            }

            /* 8. SELECCIÓN EN LA TERMINAL */
            .xterm .xterm-selection div,
            .xterm-selection div,
            .terminal .xterm-selection div,
            .terminal-wrapper .xterm-selection div {
                background-color: var(--yt-sel-bg, rgba(255, 255, 255, 0.35)) !important;
                outline: 1.5px solid var(--yt-sel-border, #ffffff) !important;
                outline-offset: -1px;
                box-shadow: 0 0 8px var(--yt-sel-border, rgba(255, 255, 255, 0.6)) !important;
                border-radius: 2px !important;
            }

            .xterm-rows ::selection {
                background-color: var(--yt-sel-bg, rgba(255, 255, 255, 0.35)) !important;
            }
                /* 9. SUBIR EL EDITOR (Y SU .split-view-view) SOBRE TERMINAL / PORTS CUANDO HAY HOVER O AUTOCOMPLETADO */
            .split-view-view:has(> .part.panel),
            .monaco-workbench .part.panel {
                z-index: 1 !important;
            }

            .split-view-view:has(.part.editor .suggest-widget.visible, .part.editor .monaco-hover, .part.editor .parameter-hints-widget.visible),
            .monaco-workbench .part.editor:has(.suggest-widget.visible, .monaco-hover, .parameter-hints-widget.visible) {
                z-index: 500 !important;
            }

            .monaco-workbench .overflowingContentWidgets,
            .monaco-workbench .overflowingOverlayWidgets,
            .monaco-editor .suggest-widget,
            .monaco-editor .parameter-hints-widget,
            .monaco-editor .monaco-hover {
                z-index: 10000 !important;
            }

            /* También ocultar/bajar tooltips de pestañas mientras haya un popup abierto */
            body:has(.suggest-widget.visible, .monaco-editor .monaco-hover, .parameter-hints-widget.visible) .workbench-hover-container {
                z-index: 1 !important;
                pointer-events: none !important;
            }
                /* VISUALIZADOR EN CUALQUIER VENTANA DEL PANEL INFERIOR */
            .part.panel > .content {
                position: relative !important;
            }

            /* Transparentar el fondo de Problems, Output, Debug Console, Terminal y Ports */
            .monaco-workbench .part.panel .composite,
            .monaco-workbench .part.panel .pane-body,
            .monaco-workbench .part.panel .pane,
            .monaco-workbench .part.panel .pane.expanded,
            .monaco-workbench .part.panel .pane.horizontal,
            .monaco-workbench .part.panel .pane.merged-header,
            .monaco-workbench .part.panel .monaco-grid-view,
            .monaco-workbench .part.panel .split-view-container,
            .monaco-workbench .part.panel .split-view-view,
            .monaco-workbench .part.panel .monaco-scrollable-element,
            .monaco-workbench .part.panel .xterm-scrollable-element,
            .monaco-workbench .part.panel .terminal-groups-container,
            .monaco-workbench .part.panel .terminal-split-pane,
            .monaco-workbench .part.panel .terminal-outer-container,
            .monaco-workbench .part.panel .terminal-wrapper,
            .monaco-workbench .part.panel .xterm,
            .monaco-workbench .part.panel .xterm-viewport,
            .monaco-workbench .part.panel .xterm-screen,
            .monaco-workbench .part.panel .markers-panel-container,
            .monaco-workbench .part.panel .markers-panel,
            .monaco-workbench .part.panel .output-view,
            .monaco-workbench .part.panel .repl,
            .monaco-workbench .part.panel .repl-tree,
            .monaco-workbench .part.panel .monaco-list,
            .monaco-workbench .part.panel .monaco-list-rows,
            .monaco-workbench .part.panel .monaco-editor,
            .monaco-workbench .part.panel .monaco-editor-background,
            .monaco-workbench .part.panel .monaco-editor .margin,
            .monaco-workbench .part.panel .monaco-editor .overflow-guard {
                background: transparent !important;
                background-color: transparent !important;
            }

            /* Bordeado negro en el texto de Problems, Output, Debug Console y Ports */
            .part.panel .monaco-list-row,
            .part.panel .monaco-editor .view-lines {
                text-shadow:
                    -1px -1px 0 #000,
                     1px -1px 0 #000,
                    -1px  1px 0 #000,
                     1px  1px 0 #000,
                     0 0 3px #000,
                     0 2px 4px rgba(0, 0, 0, 0.95) !important;
            }

            /* Input de Debug Console con leve tinte para ubicarlo fácil */
            .part.panel .repl-input-wrapper {
                background-color: rgba(12, 12, 16, 0.55) !important;
            }
        `;
        document.head.appendChild(style);
    }

    function start() {
        injectCustomStyles();

        const editor = document.querySelector('.part.editor');
        if (!editor) {
            setTimeout(start, 100);
            return;
        }

        video = document.getElementById('yt-stream-bg');
        if (!video) {
            video = document.createElement('video');
            video.id = 'yt-stream-bg';
            video.autoplay = true;
            video.muted = true;
            video.playsInline = true;
            video.style.opacity = '0';
            video.style.filter = 'brightness(0.90) contrast(1.05)';
            editor.prepend(video);
        }

        initWS();
        attachTerminalCanvas();

        if (!isDrawing) {
            isDrawing = true;
            drawLoop();
        }
    }

    function attachTerminalCanvas() {
        const panelContent = document.querySelector('.part.panel > .content');
        if (!panelContent) {
            setTimeout(attachTerminalCanvas, 200);
            return;
        }

        if (!canvas) {
            canvas = document.createElement('canvas');
            canvas.id = 'terminal-audio-vis';
            canvas.style.position = 'absolute';
            canvas.style.top = '0';
            canvas.style.left = '0';
            canvas.style.width = '100%';
            canvas.style.height = '100%';
            canvas.style.pointerEvents = 'none';
            canvas.style.zIndex = '0';
            canvas.style.opacity = '0.90';
            ctx = canvas.getContext('2d');
        }

        if (canvas.parentElement !== panelContent) {
            panelContent.prepend(canvas);
        }

        const updateSize = () => {
            if (panelContent.clientWidth > 0 && panelContent.clientHeight > 0) {
                if (canvas.width !== panelContent.clientWidth || canvas.height !== panelContent.clientHeight) {
                    canvas.width = panelContent.clientWidth;
                    canvas.height = panelContent.clientHeight;
                }
            }
        };
        updateSize();

        if (terminalResizeObserver) {
            terminalResizeObserver.disconnect();
        }
        terminalResizeObserver = new ResizeObserver(updateSize);
        terminalResizeObserver.observe(panelContent);
    }

    function setupAudio(stream) {
        try {
            if (!audioCtx) {
                audioCtx = new (window.AudioContext || window.webkitAudioContext)();
                analyser = audioCtx.createAnalyser();
                analyser.fftSize = 1024;
                analyser.smoothingTimeConstant = 0.40;
                dataArray = new Uint8Array(analyser.frequencyBinCount);
            }

            if (audioCtx.state === 'suspended') {
                audioCtx.resume();
            }

            const audioStream = new MediaStream(stream.getAudioTracks());
            const source = audioCtx.createMediaStreamSource(audioStream);
            source.connect(analyser);
        } catch(e) {}
    }

    function updateOpenTabsCache() {
        const now = performance.now();
        if (now - lastDomScan < 700) return;
        lastDomScan = now;

        const openTabElements = document.querySelectorAll('.tabs-and-actions-container .tab .label-name, .tab .tab-label');
        const openNames = new Set(Array.from(openTabElements).map(el => el.textContent.trim()));

        const explorerRows = document.querySelectorAll('.explorer-viewlet .monaco-list-row');
        const nextActiveExplorer = [];

        explorerRows.forEach(row => {
            const label = row.querySelector('.label-name');
            if (label && openNames.has(label.textContent.trim())) {
                nextActiveExplorer.push({ row, label });
            } else {
                if (row && row.style && row.style.borderLeft) {
                    row.style.removeProperty('border-left');
                    row.style.removeProperty('transform');
                    row.style.removeProperty('background-color');
                }
                if (label && label.style && label.style.textShadow) {
                    label.style.removeProperty('color');
                    label.style.removeProperty('font-weight');
                    label.style.removeProperty('text-shadow');
                }
            }
        });
        cachedOpenRows = nextActiveExplorer;
    }

    let frameCount = 0;
    function updateAllVisualEffects(bassPulse, rawBass) {
        frameCount++;

        if (frameCount % 10 === 0 && video && video.readyState >= 2) {
            try {
                colorCtx.drawImage(video, 0, 0, 1, 1);
                let [r, g, b] = colorCtx.getImageData(0, 0, 1, 1).data;
                neonColor = { r, g, b };

                let invR = 255 - r;
                let invG = 255 - g;
                let invB = 255 - b;

                const invLum = 0.299 * invR + 0.587 * invG + 0.114 * invB;
                if (invLum < 100) {
                    invR = Math.min(255, invR + 110);
                    invG = Math.min(255, invG + 110);
                    invB = Math.min(255, invB + 110);
                }

                document.documentElement.style.setProperty('--yt-sel-bg', `rgba(${invR}, ${invG}, ${invB}, 0.38)`);
                document.documentElement.style.setProperty('--yt-sel-border', `rgb(${invR}, ${invG}, ${invB})`);
                document.documentElement.style.setProperty('--vscode-terminal-selectionBackground', `rgba(${invR}, ${invG}, ${invB}, 0.38)`);
                document.documentElement.style.setProperty('--vscode-editor-findMatchBackground', `rgba(${invR}, ${invG}, ${invB}, 0.40)`);
                document.documentElement.style.setProperty('--vscode-editor-findMatchBorder', `rgb(${invR}, ${invG}, ${invB})`);
            } catch(e) {}
        }

        // CONTROL DE RETUMBO: Subido a 3.5px para que sea claramente visible
        if (kickCooldown > 0) {
            kickCooldown--;
            if (kickCooldown <= 2) shakeOffset = 0;
        } else if (rawBass > 140 && (rawBass - lastBass > 9)) {
            shakeOffset = 3.5; // Salto visible de 3.5px
            kickCooldown = 5;
        }
        lastBass = rawBass;

        const { r, g, b } = neonColor;
        const luminance = 0.299 * r + 0.587 * g + 0.114 * b;
        const isTooDark = luminance < 65;

        const displayColor = isTooDark ? '#ffffff' : `rgb(${r}, ${g}, ${b})`;
        const glowColor = isTooDark ? 'rgba(255, 255, 255, 0.85)' : `rgb(${r}, ${g}, ${b})`;

        const glowPx = Math.round(bassPulse * 12);
        const shadowText = bassPulse > 0.15 
            ? `0 0 1px #fff, 0 0 ${glowPx}px ${glowColor}, 0 0 ${glowPx * 2}px ${glowColor}` 
            : (isTooDark ? '0 0 2px rgba(255,255,255,0.7)' : 'none');

        // 1. ANIMAR ARCHIVOS DEL EXPLORER
        try {
            updateOpenTabsCache();
            for (let i = 0; i < cachedOpenRows.length; i++) {
                const { row, label } = cachedOpenRows[i];
                if (label && label.style) {
                    label.style.setProperty('color', displayColor, 'important');
                    label.style.setProperty('font-weight', 'bold', 'important');
                    label.style.setProperty('text-shadow', shadowText, 'important');
                }
                if (row && row.style) {
                    row.style.setProperty('transform', shakeOffset !== 0 ? `translateX(${shakeOffset}px)` : 'none', 'important');
                    row.style.setProperty('border-left', `3px solid ${glowColor}`, 'important');
                    row.style.setProperty('background-color', bassPulse > 0.30 
                        ? (isTooDark ? `rgba(255, 255, 255, ${bassPulse * 0.12})` : `rgba(${r}, ${g}, ${b}, ${bassPulse * 0.15})`)
                        : 'transparent', 'important');
                }
            }
        } catch(err) {}

        // 2. ANIMAR PESTAÑAS DE TERMINAL (DIRECTO A span.monaco-highlighted-label Y A LA CAJA)
        try {
            const termEntries = document.querySelectorAll('.terminal-tabs-entry');
            if (termEntries && termEntries.length > 0) {
                const bgTabVal = bassPulse > 0.25 
                    ? (isTooDark ? `rgba(255, 255, 255, ${bassPulse * 0.12})` : `rgba(${r}, ${g}, ${b}, ${bassPulse * 0.15})`)
                    : 'transparent';

                for (let k = 0; k < termEntries.length; k++) {
                    const entry = termEntries[k];

                    // FORZAR COLOR DIRECTO A TODAS LAS ETIQUETAS INTERNAS (INCLUYENDO monaco-highlighted-label Y CODICONS)
                    entry.querySelectorAll('span, .monaco-highlighted-label, .label-name, .codicon').forEach(child => {
                        child.style.setProperty('color', displayColor, 'important');
                        child.style.setProperty('text-shadow', shadowText, 'important');
                    });

                    // Retumbo visible de 3.5px y borde neón lateral
                    entry.style.setProperty('transform', shakeOffset !== 0 ? `translateX(${shakeOffset}px)` : 'none', 'important');
                    entry.style.setProperty('border-left', `3px solid ${glowColor}`, 'important');
                    entry.style.setProperty('background-color', bgTabVal, 'important');
                }
            }
        } catch(err) {}
    }

    let lastRenderTime = 0;
    const FRAME_INTERVAL = 1000 / 35;

    function drawLoop(timestamp) {
        requestAnimationFrame(drawLoop);

        if (timestamp - lastRenderTime < FRAME_INTERVAL) return;
        lastRenderTime = timestamp;

        let bassPulse = 0;
        let rawBass = 0;

        if (analyser && dataArray) {
            analyser.getByteFrequencyData(dataArray);
            rawBass = (dataArray[1] + dataArray[2] + dataArray[3] + dataArray[4]) / 4;
            bassPulse = Math.min(1, Math.max(0, (rawBass - 40) / 150));
        }

        try {
            updateAllVisualEffects(bassPulse, rawBass);
        } catch(e) {}

        if (!ctx || !canvas || !video || video.readyState < 2) return;

        const nowMs = performance.now();
        if (nowMs - lastTermCheck > 500) {
            lastTermCheck = nowMs;
            const panelContent = document.querySelector('.part.panel > .content');
            if (panelContent && canvas && canvas.parentElement !== panelContent) {
                attachTerminalCanvas();
            }
        }

        ctx.clearRect(0, 0, canvas.width, canvas.height);

        const SENSITIVITY = 1.10;   
        const NOISE_FLOOR = 30;     
        const numBarsPerSide = 24;  
        const totalBars = numBarsPerSide * 2;
        const barWidth = canvas.width / totalBars;
        const blockHeight = 4;      
        const blockGap = 2;         
        const centerX = canvas.width / 2;
        const maxHeight = canvas.height * 0.98;

        ctx.save();
        ctx.beginPath();

        for (let i = 0; i < numBarsPerSide; i++) {
            const binIndex = Math.min(63, Math.floor(Math.pow(i / numBarsPerSide, 1.4) * 45) + 1);
            const rawFreq = (dataArray && dataArray[binIndex]) ? dataArray[binIndex] : 0;

            const cleanFreq = Math.max(0, rawFreq - NOISE_FLOOR);
            const boostedFreq = Math.min(255, cleanFreq * SENSITIVITY);

            const barHeight = (boostedFreq / 255) * maxHeight;
            const totalBlocks = Math.floor(barHeight / (blockHeight + blockGap));

            const w = barWidth - 3;
            const xRight = centerX + (i * barWidth) + 1;
            const xLeft  = centerX - ((i + 1) * barWidth) + 2;

            for (let b = 0; b < totalBlocks; b++) {
                const y = canvas.height - (b + 1) * (blockHeight + blockGap) - 2;
                ctx.rect(xRight, y, w, blockHeight);
                ctx.rect(xLeft, y, w, blockHeight);
            }
        }

        ctx.clip();
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);

        const grad = ctx.createLinearGradient(0, canvas.height, 0, canvas.height - maxHeight);
        grad.addColorStop(0, 'rgba(0, 255, 128, 0.35)');
        grad.addColorStop(0.5, 'rgba(0, 200, 255, 0.35)');
        grad.addColorStop(1, 'rgba(255, 0, 180, 0.45)');
        ctx.fillStyle = grad;
        ctx.fill();

        ctx.restore();
    }

    function initWS() {
        ws = new WebSocket(WS_URL);

        ws.onopen = () => ws.send(JSON.stringify({ type: 'ready' }));

        ws.onmessage = async (e) => {
            const data = JSON.parse(e.data);

            if (data.type === 'offer') {
                if (video && video.srcObject) {
                    try { video.srcObject.getTracks().forEach(t => t.stop()); } catch(e) {}
                    video.srcObject = null;
                }

                if (pc) {
                    try { pc.close(); } catch(err) {}
                    pc = null;
                }
                candidateQueue = [];
                pc = new RTCPeerConnection({ iceServers: [] });

                pc.ontrack = (event) => {
                    if (event.track.kind === 'video') {
                        if (video.srcObject !== event.streams[0]) {
                            video.srcObject = event.streams[0];
                            video.play().catch(() => {});
                            video.style.opacity = '0.40';
                        }
                    } else if (event.track.kind === 'audio') {
                        setupAudio(event.streams[0]);
                    }
                };

                pc.onicecandidate = (event) => {
                    if (event.candidate && ws?.readyState === WebSocket.OPEN) {
                        ws.send(JSON.stringify({ type: 'candidate', candidate: event.candidate }));
                    }
                };

                await pc.setRemoteDescription(new RTCSessionDescription(data.sdp));

                while (candidateQueue.length > 0) {
                    const cand = candidateQueue.shift();
                    await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
                }

                const answer = await pc.createAnswer();
                await pc.setLocalDescription(answer);
                ws.send(JSON.stringify({ type: 'answer', sdp: pc.localDescription }));
            } else if (data.type === 'candidate' && pc) {
                if (!pc.remoteDescription) {
                    candidateQueue.push(data.candidate);
                } else {
                    await pc.addIceCandidate(new RTCIceCandidate(data.candidate)).catch(() => {});
                }
            } else if (data.type === 'state') {
                video.style.opacity = data.playing ? '0.40' : '0';
                if (canvas) canvas.style.opacity = data.playing ? '0.90' : '0';
                if (data.playing) {
                    video.play().catch(() => {});
                    if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume();
                }
            }
        };

        ws.onclose = () => {
            if (video) video.style.opacity = '0';
            if (canvas) canvas.style.opacity = '0';
            setTimeout(initWS, 3000);
        };
    }

    start();
})();