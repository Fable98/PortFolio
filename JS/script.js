
(function () {
    'use strict';

    const prefersReducedMotion =
        window.matchMedia &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const heroSection = document.getElementById('home');
    const scratchCanvas = document.getElementById('scratch-canvas');
    const scratchPrompt = document.getElementById('scratch-prompt');
    const scratchProgress = document.getElementById('scratch-progress');
    const scratchToggleBtn = document.getElementById('scratch-toggle-btn');

    let isRevealedState = prefersReducedMotion;

    function updateScratchHud(pct) {
        if (scratchProgress) {
            const padded = String(pct).padStart(2, '0');
            scratchProgress.textContent = padded + '% REVEALED';
        }

        if (scratchPrompt && pct >= 8) {
            scratchPrompt.classList.add('is-dimmed');
        } else if (scratchPrompt && pct === 0) {
            scratchPrompt.classList.remove('is-dimmed');
        }

        if (scratchToggleBtn) {
            if (pct >= 98) {
                isRevealedState = true;
                scratchToggleBtn.textContent = 'RESET LAYER';
            } else if (pct === 0) {
                isRevealedState = false;
                scratchToggleBtn.textContent = 'REVEAL ALL';
            }
        }
    }

    let scratchEngine = null;
    if (heroSection && scratchCanvas && typeof window.PixelScratchEngine === 'function') {
        const isSmallViewport = window.innerWidth <= 768;

        scratchEngine = new window.PixelScratchEngine({
            canvas: scratchCanvas,
            container: heroSection,
            pixelSize: isSmallViewport ? 12 : 12,
            revealRadius: isSmallViewport ? 44 : 44,
            coverColor: '#1D1D1D',
            edgeChance: 0.62,
            coreRatio: 0.54,
            onProgress: updateScratchHud
        });

        scratchEngine.init();
    }

    if (scratchToggleBtn && scratchEngine) {
        scratchToggleBtn.addEventListener('click', function () {
            if (isRevealedState) {
                isRevealedState = false;
                scratchEngine.reset();
                scratchToggleBtn.textContent = 'REVEAL ALL';
            } else {
                isRevealedState = true;
                scratchEngine.revealAll(false);
                scratchToggleBtn.textContent = 'RESET LAYER';
            }
        });
    }
    const typingEl = document.getElementById('typing-text');
    const roles = [
        'Full-Stack Developer',
        'Software Developer',
        'Systems & Interface Builder',
        'ISE Student & Technologist'
    ];

    if (typingEl && !prefersReducedMotion) {
        let roleIndex = 0;
        let charIndex = roles[0].length;
        let isDeleting = true;

        function tickTyping() {
            const current = roles[roleIndex];

            if (isDeleting) {
                charIndex--;
                typingEl.textContent = current.slice(0, charIndex);

                if (charIndex === 0) {
                    isDeleting = false;
                    roleIndex = (roleIndex + 1) % roles.length;
                    setTimeout(tickTyping, 320);
                    return;
                }
                setTimeout(tickTyping, 38);
            } else {
                charIndex++;
                typingEl.textContent = current.slice(0, charIndex);

                if (charIndex === current.length) {
                    isDeleting = true;
                    setTimeout(tickTyping, 2000);
                    return;
                }
                setTimeout(tickTyping, 68);
            }
        }

        setTimeout(tickTyping, 1800);
    }
    const cursorDot = document.querySelector('.cursor-dot');
    const cursorCircle = document.querySelector('.cursor-circle');
    const hasFinePointer =
        window.matchMedia &&
        window.matchMedia('(pointer: fine)').matches;

    if (cursorDot && cursorCircle && hasFinePointer && !prefersReducedMotion) {
        let mouseX = window.innerWidth * 0.5;
        let mouseY = window.innerHeight * 0.5;
        let circleX = mouseX;
        let circleY = mouseY;
        let cursorVisible = false;

        cursorDot.style.opacity = '0';
        cursorCircle.style.opacity = '0';

        window.addEventListener('pointermove', function (e) {
            if (e.pointerType === 'touch') return;
            mouseX = e.clientX;
            mouseY = e.clientY;

            if (!cursorVisible) {
                cursorVisible = true;
                circleX = mouseX;
                circleY = mouseY;
                cursorDot.style.opacity = '1';
                cursorCircle.style.opacity = '1';
            }

            cursorDot.style.left = mouseX + 'px';
            cursorDot.style.top = mouseY + 'px';
        }, { passive: true });

        document.addEventListener('pointerleave', function () {
            cursorVisible = false;
            cursorDot.style.opacity = '0';
            cursorCircle.style.opacity = '0';
        });

        function animateCursorCircle() {
            const ease = 0.18;
            circleX += (mouseX - circleX) * ease;
            circleY += (mouseY - circleY) * ease;

            cursorCircle.style.left = circleX + 'px';
            cursorCircle.style.top = circleY + 'px';

            requestAnimationFrame(animateCursorCircle);
        }

        requestAnimationFrame(animateCursorCircle);

        const interactiveTargets = document.querySelectorAll(
            'a, button, .stack-row, .project-entry'
        );

        interactiveTargets.forEach(function (el) {
            el.addEventListener('pointerenter', function () {
                cursorCircle.classList.add('is-hovering');
            });
            el.addEventListener('pointerleave', function () {
                cursorCircle.classList.remove('is-hovering');
            });
        });
    }
    const scrollButtons = document.querySelectorAll('[data-scroll-target]');
    scrollButtons.forEach(function (btn) {
        btn.addEventListener('click', function () {
            const targetSelector = btn.getAttribute('data-scroll-target');
            const target = targetSelector ? document.querySelector(targetSelector) : null;
            if (target) {
                target.scrollIntoView({
                    behavior: prefersReducedMotion ? 'auto' : 'smooth'
                });
            }
        });
    });

    /* =========================================================
       5. SCROLL-TRIGGERED EDITORIAL REVEALS
       ========================================================= */
    const revealEls = document.querySelectorAll('[data-reveal]');
    if (revealEls.length > 0) {
        if (prefersReducedMotion || typeof IntersectionObserver !== 'function') {
            revealEls.forEach(function (el) {
                el.classList.add('is-visible');
            });
        } else {
            const observer = new IntersectionObserver(
                function (entries) {
                    entries.forEach(function (entry) {
                        if (entry.isIntersecting) {
                            entry.target.classList.add('is-visible');
                            observer.unobserve(entry.target);
                        }
                    });
                },
                {
                    threshold: 0.12,
                    rootMargin: '0px 0px -40px 0px'
                }
            );

            revealEls.forEach(function (el) {
                observer.observe(el);
            });
        }
    }
    const stackRows = document.querySelectorAll('.stack-row');
    stackRows.forEach(function (row) {
        row.addEventListener('pointerenter', function () {
            stackRows.forEach(function (r) {
                r.classList.remove('is-active');
            });
            row.classList.add('is-active');
        });
        row.addEventListener('focus', function () {
            stackRows.forEach(function (r) {
                r.classList.remove('is-active');
            });
            row.classList.add('is-active');
        });
    });
    const copyBtn = document.getElementById('copy-email-btn');
    if (copyBtn) {
        copyBtn.addEventListener('click', function () {
            const text = copyBtn.getAttribute('data-copy');
            if (!text) return;

            if (navigator.clipboard && navigator.clipboard.writeText) {
                navigator.clipboard.writeText(text).then(function () {
                    copyBtn.textContent = 'COPIED';
                    setTimeout(function () {
                        copyBtn.textContent = 'COPY';
                    }, 1800);
                }).catch(function () {
                    copyBtn.textContent = 'FAILED';
                });
            }
        });
    }

    const footerYear = document.getElementById('footer-year');
    if (footerYear) {
        footerYear.textContent = String(new Date().getFullYear());
    }
})();
