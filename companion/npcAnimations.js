/* UniVerse NPC animation controller. Load this file before companion.js.
   Register future sprites in SPRITES; companion.js needs no new animation code.
   A missing sprite simply falls back to the original expression image. */
(function () {
    "use strict";

    const SPRITES = {
        rei: {
            idle: {
                url: "../images/rei/rei_idle_spritesheet.png",
                frames: 8,
                frameMs: 160,
                restMs: [3000, 5500]
            },
            walk: {
                url: "../images/rei/rei_walk_spritesheet.png",
                frames: 8,
                frameMs: 115
            }
        },
        kal: {
            // idle: { url: "../images/kal/kal_idle_spritesheet.png", frames: 8, frameMs: 160 }
        }
    };

    function create({ container, image, sprite, getCharacter, getState }) {
        const cache = new Map();
        const motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
        let timer = null;
        let generation = 0;
        let expression = "idle";
        let activeName = null;
        // Canvas isolates source frames so scaled backgrounds cannot bleed.
        const canvas = document.createElement("canvas");
        canvas.className = "npc-frame-canvas";
        canvas.setAttribute("aria-hidden", "true");
        const ctx = canvas.getContext("2d", { alpha: true });
        sprite.replaceChildren(canvas);

        function load(url) {
            if (!cache.has(url)) {
                const promise = new Promise((resolve, reject) => {
                    const img = new Image();
                    img.onload = () => resolve(img);
                    img.onerror = () => reject(new Error(`NPC sprite failed: ${url}`));
                    img.src = url;
                    if (img.complete && img.naturalWidth) resolve(img);
                });
                cache.set(url, promise);
                promise.catch(() => cache.delete(url));
            }
            return cache.get(url);
        }

        function stop() {
            generation++;
            clearTimeout(timer);
            timer = null;
            activeName = null;
            sprite.classList.remove("is-active");
            if (ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
            image.classList.remove("sprite-hidden");
            container.removeAttribute("data-npc-animation");
        }

        function desiredAnimation() {
            if (motionQuery.matches || document.hidden) return null;
            const state = getState();
            if (state === "moving") return "walk";
            if (state === "idle" && expression === "idle") return "idle";
            // Future wave, talking and reaction sprites can be mapped here.
            return null;
        }

        function refresh() {
            const character = getCharacter();
            const name = desiredAnimation();
            const definition = SPRITES[character]?.[name];
            if (!definition || !definition.url || definition.frames < 2) {
                stop();
                return;
            }
            if (activeName === `${character}:${name}`) return;
            stop();
            const token = generation;
            load(definition.url).then(img => {
                if (token !== generation || desiredAnimation() !== name || getCharacter() !== character) return;
                const frames = definition.frames;
                const frameWidth = img.naturalWidth / frames;
                const frameHeight = img.naturalHeight;
                if (!Number.isInteger(frameWidth)) {
                    console.warn("NPC sprite width must divide evenly by its frame count", definition.url);
                    return;
                }
                if (!ctx) {
                    console.warn("NPC canvas renderer unavailable; using static image.");
                    return;
                }
                // Match the existing image height and preserve source aspect ratio.
                const height = image.getBoundingClientRect().height || 255;
                const scale = height / frameHeight;
                const width = frameWidth * scale;
                const dpr = Math.min(window.devicePixelRatio || 1, 3);
                canvas.width = Math.max(1, Math.round(width * dpr));
                canvas.height = Math.max(1, Math.round(height * dpr));
                canvas.style.width = `${width}px`;
                canvas.style.height = `${height}px`;
                sprite.style.width = `${width}px`;
                sprite.style.height = `${height}px`;
                sprite.style.backgroundImage = "none";
                // Crop a few pixels inside each frame to avoid any artwork
                // leaking across source cell boundaries.
                const inset = Math.min(definition.insetPx ?? 3, frameWidth / 8);
                function drawFrame(frame) {
                    ctx.clearRect(0, 0, canvas.width, canvas.height);
                    ctx.imageSmoothingEnabled = true;
                    ctx.imageSmoothingQuality = "high";
                    const sx = frame * frameWidth + inset;
                    const sw = frameWidth - 2 * inset;
                    // Keep output centered and at constant height.
                    ctx.drawImage(img, sx, 0, sw, frameHeight,
                        Math.round(inset * scale * dpr), 0,
                        canvas.width - 2 * Math.round(inset * scale * dpr), canvas.height);
                }
                sprite.classList.add("is-active");
                image.classList.add("sprite-hidden");
                container.dataset.npcAnimation = name;
                activeName = `${character}:${name}`;

                function advance(frame) {
                    if (token !== generation) return;
                    drawFrame(frame);
                    if (frame < frames - 1) {
                        timer = setTimeout(() => advance(frame + 1), definition.frameMs || 160);
                    } else {
                        const [min, max] = definition.restMs || [definition.frameMs || 160, definition.frameMs || 160];
                        timer = setTimeout(() => advance(0), min + Math.random() * (max - min));
                    }
                }
                advance(0);
            }).catch(err => console.warn(err.message));
        }

        function preload(character) {
            Object.values(SPRITES[character] || {}).forEach(def => {
                if (def.url) load(def.url).then(refresh).catch(err => console.warn(err.message));
            });
        }

        const onVisibility = () => refresh();
        document.addEventListener("visibilitychange", onVisibility);
        motionQuery.addEventListener?.("change", onVisibility);

        return {
            stop,
            preload,
            state: () => refresh(),
            expression: value => { expression = value; refresh(); },
            refresh,
            destroy: () => {
                stop();
                document.removeEventListener("visibilitychange", onVisibility);
                motionQuery.removeEventListener?.("change", onVisibility);
            }
        };
    }

    window.NPCAnimations = { create, sprites: SPRITES };
})();
