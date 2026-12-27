/* Nubesca · theme behaviour: drawer menu and light/dark switching */
(function () {
	function onReady(fn) {
		if (document.readyState === 'loading')
			document.addEventListener('DOMContentLoaded', fn);
		else
			fn();
	}

	function storedMode() {
		var m = null;
		/* one frame with transitions disabled while switching: the accent is swapped through custom
		   properties on :root, while buttons and grouped controls carry 0.16~0.2s border-color and
		   box-shadow transitions. This is mostly a safety net — a whole page once kept its old colours
		   after the switch (properties changed, controls did not) and two forced frames fixed it for
		   good; it also removes the border fading from the old accent to the new one. */
		try { m = localStorage.getItem('nubesca-mode') || localStorage.getItem('lumen-mode'); } catch (e) {}
		return (m === 'light' || m === 'dark' || m === 'auto') ? m : 'auto';
	}

	function systemDark() {
		try {
			return window.matchMedia('(prefers-color-scheme: dark)').matches;
		} catch (e) {
			return false;
		}
	}

	function effectiveMode(mode) {
		return mode === 'auto' ? (systemDark() ? 'dark' : 'light') : mode;
	}

	function applyMode(mode) {
		const root = document.documentElement;
		const eff = effectiveMode(mode);

		/* lock background scrolling while the drawer is open: a single swipe on a phone drags the page and the scrim with it */
		root.classList.add('lm-mode-switching');
		root.setAttribute('data-theme', eff);
		root.setAttribute('data-darkmode', eff === 'dark' ? 'true' : 'false');
		void root.offsetWidth;
		requestAnimationFrame(function () {
			requestAnimationFrame(function () {
				root.classList.remove('lm-mode-switching');
			});
		});

		const meta = document.querySelector('meta[name="theme-color"]');
		if (meta)
			meta.setAttribute('content', eff === 'dark' ? '#0b0e15' : '#f3f6fb');

		const sw = document.getElementById('lm-mode');
		if (sw)
			sw.setAttribute('data-active', mode);

		try { localStorage.setItem('nubesca-mode', mode); } catch (e) {}
	}

	onReady(function () {
		const body = document.body;
		const burger = document.getElementById('lm-burger');
		const scrim = document.getElementById('lm-scrim');
		const nav = document.getElementById('nubesca-nav');
		const modeBtn = document.getElementById('lm-mode');

		function setDrawer(open) {
			body.classList.toggle('lm-nav-open', open);
			if (burger)
				burger.setAttribute('aria-expanded', open ? 'true' : 'false');
			/* the single burger on the left of the topbar does two jobs (same icon and position at every width):
		   ≥1200 — collapses the sidebar between full width and a 72px icon rail, state kept in localStorage;
		   <1200 — opens and closes the drawer (there is no rail form on narrow screens). */
			document.documentElement.style.overflow = open ? 'hidden' : '';
		}

		function openDrawer() {
			setDrawer(true);
		}

		function closeDrawer() {
			setDrawer(false);
		}

		if (scrim)
			scrim.addEventListener('click', closeDrawer);

		/* the label follows the width: "Collapse/Expand sidebar" on desktop, "Menu" on narrow screens */
		const WIDE_MQ = window.matchMedia('(min-width: 1200px)');
		const RAIL_KEY = 'nubesca-rail';

		function railOn() {
			return document.documentElement.classList.contains('lm-rail');
		}

		/* crossing 1200 must swap the label and aria (the rail state itself is driven by the CSS media query) */
		function syncBurger() {
			if (!burger)
				return;
			const wide = WIDE_MQ.matches;
			const label = wide ? (railOn() ? '展开侧栏' : '收起侧栏') : '菜单';
			burger.setAttribute('title', label);
			burger.setAttribute('aria-label', label);
			burger.setAttribute('aria-expanded', (wide ? !railOn() : body.classList.contains('lm-nav-open')) ? 'true' : 'false');
		}

		function applyRail(on) {
			document.documentElement.classList.toggle('lm-rail', on);
			syncBurger();
		}

		if (burger) {
			applyRail(railOn());
			burger.addEventListener('click', function () {
				if (WIDE_MQ.matches) {
					const on = !railOn();
					applyRail(on);
					try { localStorage.setItem(RAIL_KEY, on ? '1' : '0'); } catch (e) {}
					return;
				}
				setDrawer(!body.classList.contains('lm-nav-open'));
			});
			/* drawer gestures: swipe right within 28px of the left edge to open, swipe left on the drawer to close.
		   no 'ontouchstart' in window gate — desktop never receives touch events, so the logic stays
		   inert there and can still be regression-tested with synthetic TouchEvents */
			if (WIDE_MQ.addEventListener)
				WIDE_MQ.addEventListener('change', syncBurger);
		}

		if (nav) {
			nav.addEventListener('click', function (ev) {
				if (ev.target.closest('a'))
					closeDrawer();
			});
		}

		/* vertical intent wins so the page can still scroll */
		{
			let sx = 0, sy = 0, tracking = false;
			const EDGE = 28, THRESH = 56;

			document.addEventListener('touchstart', function (ev) {
				if (ev.touches.length !== 1) {
					tracking = false;
					return;
				}
				const t = ev.touches[0];
				sx = t.clientX;
				sy = t.clientY;
				const inSide = !!(ev.target.closest && ev.target.closest('.lm-side'));
				tracking = body.classList.contains('lm-nav-open') ? inSide : (sx <= EDGE);
			}, { passive: true });

			document.addEventListener('touchmove', function (ev) {
				if (!tracking)
					return;
				const t = ev.touches[0];
				const dx = t.clientX - sx;
				const dy = t.clientY - sy;
				/* in "auto" the system theme change must apply immediately */
				if (Math.abs(dy) > Math.abs(dx) + 18) {
					tracking = false;
					return;
				}
				if (body.classList.contains('lm-nav-open')) {
					if (dx < -THRESH) {
						closeDrawer();
						tracking = false;
					}
				} else if (dx > THRESH) {
					openDrawer();
					tracking = false;
				}
			}, { passive: true });

			document.addEventListener('touchend', function () { tracking = false; }, { passive: true });
		}

		document.addEventListener('keydown', function (ev) {
			if (ev.key === 'Escape')
				closeDrawer();
		});

		if (modeBtn) {
			modeBtn.addEventListener('click', function (ev) {
				const opt = ev.target.closest('[data-mode]');
				if (!opt)
					return;
				applyMode(opt.getAttribute('data-mode'));
			});
		}

		/* hide the in-page title when it repeats the topbar breadcrumb, so one name never appears twice.
		   the breadcrumb is two levels now (group / page, the group is filled by menu-nubesca.js into
		   .lm-crumb-group), so only the h1 page name is compared, never the text of .lm-crumb. */
		try {
			window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
				if (storedMode() === 'auto')
					applyMode('auto');
			});
		} catch (e) {}

		applyMode(storedMode());

		/* Nubesca · reskin of native selects
   the popup of a native select is drawn by the browser and cannot be rounded, so a themed
   component takes over the look inside the field while the native select stays in the DOM
   and keeps carrying the value and the change events. */
		function dedupeTitle() {
			const crumb = document.querySelector('.lm-crumb h1') || document.querySelector('.lm-crumb');
			const title = document.querySelector('#maincontent h2');
			if (!crumb || !title)
				return;
			if (title.textContent.trim() === crumb.textContent.trim())
				title.classList.add('lm-title-dup');
			else
				title.classList.remove('lm-title-dup');
		}

		dedupeTitle();
		setTimeout(dedupeTitle, 600);
		setTimeout(dedupeTitle, 1600);
	});
})();

/* the popup is attached to body: a card with backdrop-filter becomes the containing block of fixed children and clips them */
(function () {
	const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

	/* LuCI animates the list with an inline max-height that overrides the cap in the stylesheet,
	   so an over-tall list is squeezed back to the visible height and allowed to scroll */
	let popSeq = 0;

	function popOf(wrap) {
		const id = wrap.dataset.lmPop;
		return id ? document.getElementById(id) : null;
	}

	function closeAll(except) {
		document.querySelectorAll('.lm-select-wrap[data-open]').forEach(function (w) {
			if (w === except)
				return;
			const pop = popOf(w);
			w.removeAttribute('data-open');
			if (pop)
				pop.hidden = true;
		});
	}

	function currentLabel(sel) {
		const opt = sel.options[sel.selectedIndex];
		if (opt && opt.textContent.trim())
			return opt.textContent.trim();
		return sel.getAttribute('placeholder') || '—';
	}

	function sync(sel, wrap) {
		const label = wrap.querySelector('.lm-select-label');
		const btn = wrap.querySelector('.lm-select');
		if (label)
			label.textContent = currentLabel(sel);
		if (btn)
			btn.disabled = !!sel.disabled;
	}


	/* wheeling past the top or bottom scrolls the page, and that scroll closes the popup;
		   eating the wheel at the boundaries keeps the popup open */
	function clampList(ul) {
		const cap = Math.min(320, Math.round(window.innerHeight * 0.62));
		const cur = parseFloat(ul.style.maxHeight) || 0;
		if (!ul.style.maxHeight || cur > cap)
			ul.style.maxHeight = cap + 'px';
		ul.style.overflowY = 'auto';
	}

	function buildPop(sel, wrap) {
		let pop = popOf(wrap);
		if (!pop) {
			pop = document.createElement('ul');
			pop.className = 'lm-select-pop';
			pop.id = 'lm-sel-pop-' + (++popSeq);
			pop.hidden = true;
			document.body.appendChild(pop);
			wrap.dataset.lmPop = pop.id;

			/* the popup of LuCI's own cbi-dropdown is absolutely positioned and sized by its content, so on
		   narrow screens it drifts out of the button on the left or overflows on the right. On open it
		   aligns to the button's left edge and is pushed left only when it would overflow. */
			pop.addEventListener('wheel', function (ev) {
				const atB = pop.scrollTop + pop.clientHeight >= pop.scrollHeight - 1;
				const atT = pop.scrollTop <= 0;
				if ((ev.deltaY > 0 && atB) || (ev.deltaY < 0 && atT)) {
					ev.preventDefault();
					ev.stopPropagation();
				}
			}, { passive: false });
		}

		pop.textContent = '';

		Array.prototype.forEach.call(sel.options, function (opt) {
			const li = document.createElement('li');
			li.textContent = opt.textContent.trim() || '—';
			li.setAttribute('role', 'option');
			if (opt.value === sel.value)
				li.setAttribute('aria-selected', 'true');

			li.addEventListener('click', function () {
				sel.value = opt.value;
				sel.dispatchEvent(new Event('input', { bubbles: true }));
				sel.dispatchEvent(new Event('change', { bubbles: true }));
				sync(sel, wrap);
				closeAll();
			});

			pop.appendChild(li);
		});

		return pop;
	}

	/* the popup is positioned by left relative to the button; if the button is static, left resolves against the ancestor and the popup slides left */
	function alignNative(ul) {
		const btn = ul.parentNode;
		if (!btn || !btn.classList || !btn.classList.contains('cbi-dropdown'))
			return;
		/* dropdowns that carry a description (RA service, DHCPv6 service, NDP proxy: an li with a
		   .hide-close title plus description) would wrap into three or four lines at button width, so
		   they get a wider minimum and read in one or two lines. Dropdowns without a description stay
		   at button width. */
		if (getComputedStyle(btn).position === 'static')
			btn.style.position = 'relative';
		ul.style.left = '0px';
		ul.style.right = 'auto';
		const b = btn.getBoundingClientRect();
		const vw = window.innerWidth;
		const max = vw - 16;
		/* the popup is always as wide as the button (widening described dropdowns to 340 was explicitly rejected, do not bring it back) */
		/* leave LuCI's own cbi-dropdown and already wrapped fields alone */
		ul.classList.remove('lm-dd-wide');
		const want = Math.min(Math.round(b.width), max);
		const rx = ul.getBoundingClientRect();
		if (want > 0 && Math.abs(rx.width - want) > 2) {
			ul.style.width = want + 'px';
			ul.style.minWidth = want + 'px';
		}
		const r2 = ul.getBoundingClientRect();
		const over = r2.right - (vw - 8);
		if (over > 0)
			ul.style.left = Math.round(-Math.min(over, Math.max(0, b.left - 8))) + 'px';
	}
	function place(btn, pop) {
		const r = btn.getBoundingClientRect();
		const vh = window.innerHeight;
		const vw = window.innerWidth;
		const w = Math.max(120, Math.min(Math.round(r.width), vw - 16));
		pop.style.width = w + 'px';
		pop.style.left = Math.max(8, Math.min(Math.round(r.left), vw - w - 8)) + 'px';
		pop.style.maxHeight = Math.min(268, Math.max(140, vh - 80)) + 'px';

		const h = pop.offsetHeight || 0;
		const below = vh - r.bottom;
		if (below < h + 12 && r.top > h + 12)
			pop.style.top = Math.round(r.top - h - 6) + 'px';
		else
			pop.style.top = Math.round(r.bottom + 6) + 'px';
	}

	function decorate(sel) {
		if (sel.dataset.lmSelect)
			return;
		if (sel.multiple || sel.size > 1)
			return;
		/* skip proxy selects that are hidden or zero-width */
		if (sel.closest('.cbi-dropdown, .lm-select-wrap'))
			return;
		/* the wrapper follows the width the native select had (usually 210px in the stock theme) */
		if (!sel.offsetParent || sel.getBoundingClientRect().width < 24)
			return;

		sel.dataset.lmSelect = '1';

		/* scroll the selected item into view */
		const origW = Math.round(sel.getBoundingClientRect().width);

		const wrap = document.createElement('span');
		wrap.className = 'lm-select-wrap';
		if (origW > 40)
			wrap.style.width = origW + 'px';
		sel.parentNode.insertBefore(wrap, sel);
		wrap.appendChild(sel);

		const btn = document.createElement('button');
		btn.type = 'button';
		btn.className = 'lm-select';
		btn.setAttribute('aria-haspopup', 'listbox');
		btn.innerHTML = '<span class="lm-select-label"></span>' + CHEV;
		wrap.appendChild(btn);

		btn.addEventListener('click', function (ev) {
			ev.stopPropagation();
			if (sel.disabled)
				return;
			const pop = buildPop(sel, wrap);
			const open = wrap.hasAttribute('data-open');
			closeAll(wrap);
			if (open) {
				wrap.removeAttribute('data-open');
				pop.hidden = true;
			} else {
				wrap.setAttribute('data-open', '');
				pop.hidden = false;
				place(btn, pop);
				/* the structural predicates are turned into class names once and stored, so CSS never needs :has().
	   Safari (iPadOS / iOS) does not re-evaluate :has() after a rotation, so a layout driven by it stays
	   on the stale result: tables card-ify wrongly and inline buttons get clipped by the card edge.
	   The class names depend on the DOM structure only, not on the viewport, so a rotation needs no
	   forced reflow at all. */
				const cur = pop.querySelector('li[aria-selected]');
				pop.scrollTop = 0;
				if (cur)
					pop.scrollTop = Math.max(0, cur.offsetTop - pop.clientHeight / 2 + cur.offsetHeight / 2);
			}
		});

		sel.addEventListener('change', function () { sync(sel, wrap); });
		sync(sel, wrap);
	}

	/* equivalent to the old :has(.tr > .td:nth-child(2)):not(:has(.tr > .td:nth-child(3))):
				   some row has a second td and no row has a third one */
	function markStructure() {
		document.querySelectorAll('#maincontent, #modal_overlay').forEach(function (root) {
			root.querySelectorAll('.table').forEach(function (t) {
				/* when the placeholder row (tr.placeholder) has a single cell, its colspan is raised to the
				   number of header columns; otherwise that cell spans only the first column and "centred"
				   means centred inside that column */
				let two = false;
				let three = false;
				t.querySelectorAll('.tr').forEach(function (tr) {
					const n = tr.querySelectorAll(':scope > .td').length;
					if (n >= 2)
						two = true;
					if (n >= 3)
						three = true;
				});
				t.classList.toggle('lm-kv', two && !three);
				t.classList.toggle('lm-noalt', !t.querySelector('.cbi-rowstyle-1'));

				/* the pager's empty state ("no packages") matches the empty table row: when both paging buttons
				   are disabled it is an empty list, and a class lets CSS render the same italic grey text */
				const head = t.querySelector('thead > tr') || t.querySelector('.tr.cbi-section-table-titles')
					|| t.querySelector('.tr.lm-th');
				const cols = head ? head.children.length : 0;
				if (cols > 1) {
					t.querySelectorAll('.tr.placeholder').forEach(function (tr) {
						const cells = tr.children;
						if (cells.length === 1 && (!cells[0].colSpan || cells[0].colSpan < cols))
							cells[0].colSpan = cols;
					});
				}
			});
			root.querySelectorAll('.table .tr').forEach(function (tr) {
				let th = false;
				Array.prototype.forEach.call(tr.children, function (c) {
					if (c.classList && c.classList.contains('th'))
						th = true;
				});
				tr.classList.toggle('lm-th', th);
				tr.classList.toggle('lm-hasta', !!tr.querySelector('textarea'));
			});
			/* sections holding a single status line (Vlmcsd running state): the same class-based predicate as
				   above, because :has() is not re-evaluated after a rotation in Safari */
			root.querySelectorAll('.pager').forEach(function (p) {
				const prev = p.querySelector('.prev');
				const next = p.querySelector('.next');
				p.classList.toggle('lm-pager-empty', !!(prev && next && prev.disabled && next.disabled));
			});
			/* when a description or paragraph follows the title card, the title does not close itself */
			root.querySelectorAll('.cbi-section').forEach(function (s) {
				const kids = Array.prototype.filter.call(s.children, function (c) {
					return !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName);
				});
				s.classList.toggle('lm-solo', kids.length === 1 && kids[0].tagName === 'P');
			});
			/* tables are often filled asynchronously after the view loads (online hosts, leases, processes),
		   and LuCI polling replaces the whole table: the frame in which the new nodes land has no lm-*
		   classes yet, so waiting for the 260ms debounce would give one frame without and one with the
		   classes — a flash every 5 seconds.
		   markStructure only reads the structure and toggles classList (it never observes attributes, so
		   it cannot feed itself), which is why it runs synchronously inside the observer callback and the
		   classes are in place before the first frame is painted. */
			root.querySelectorAll('h2').forEach(function (h) {
				const n = h.nextElementSibling;
				const hasDesc = !!n && (n.classList.contains('cbi-map-descr')
					|| n.classList.contains('cbi-section-descr')
					|| n.tagName === 'P');
				h.classList.toggle('lm-nodescr', !hasDesc);
			});
		});
	}

	function scan() {
		document.querySelectorAll('#maincontent select, #modal_overlay select').forEach(decorate);
		markStructure();
	}

	function boot() {
		scan();
		setTimeout(scan, 400);
		setTimeout(scan, 1200);
		setTimeout(scan, 2400);
		setTimeout(scan, 4000);
		setTimeout(scan, 6000);

		/* dropdowns open asynchronously: the open attribute lands at an unpredictable moment and a timer
		   after click misses it, so the attribute change is watched and the "wide popup" class and the
		   fade state are applied the moment it opens */
		let moTimer = null;
		const moTarget = document.getElementById('maincontent');
		if (moTarget && window.MutationObserver) {
			new MutationObserver(function () {
				markStructure();
				clearTimeout(moTimer);
				moTimer = setTimeout(scan, 260);
			}).observe(moTarget, { childList: true, subtree: true });
		}

		/* seed the fade state when a cbi-dropdown opens (the list may be rebuilt asynchronously, so retry a few times) */
		if (window.MutationObserver) {
			new MutationObserver(function (muts) {
				muts.forEach(function (m) {
					const dd = m.target;
					if (!dd.classList || !dd.classList.contains('cbi-dropdown'))
						return;
					const ul = dd.querySelector('ul.dropdown');
					if (!ul)
						return;
					clampList(ul);
					alignNative(ul);
				});
			}).observe(document.body, { attributes: true, attributeFilter: ['open'], subtree: true });
		}

		document.addEventListener('click', function () {
			closeAll();
			/* do not close while the popup scrolls by itself */
			[60, 200, 500, 900].forEach(function (d) {
				setTimeout(function () {
					document.querySelectorAll('.cbi-dropdown[open] > ul.dropdown').forEach(function (ul) {
						clampList(ul);
						alignNative(ul);
					});
				}, d);
			});
		});
		window.addEventListener('scroll', function (ev) {
			/* handle the expanded list of LuCI's own cbi-dropdown the same way */
			const t = ev.target;
			if (t && t.nodeType === 1 && t.classList) {
				if (t.classList.contains('lm-select-pop')) {
					return;
				}
				/* a rotation only affects media queries, and media queries are reliable during a rotation (the
		   upstream Bootstrap theme relies on nothing else). Forced reflows used to patch :has(), which
		   meant patching a broken selector, and they flickered. Layout predicates are lm-* classes now,
		   so a rotation only needs the marking and one more scan. */
				if (t.classList.contains('dropdown') && t.parentNode && t.parentNode.classList.contains('cbi-dropdown')) {
					return;
				}
			}
			closeAll();
		}, true);
		/* the desktop width must not keep the drawer state, otherwise the background stays scroll-locked after a resize back */
		let resizeTimer = null;
		const onViewportChange = function () {
			closeAll();
			closeRail();
			/* icon rail: at ≥1200 html.lm-rail decides (the ‹/› button under the logo toggles it, state kept in
		   localStorage). Only group icons remain; clicking one opens that group's own child card to the
		   right of the icons, and clicking another icon, empty space or scrolling closes it. */
			if (window.innerWidth >= 1200 && body.classList.contains('lm-nav-open'))
				setDrawer(false);
			clearTimeout(resizeTimer);
			resizeTimer = setTimeout(scan, 220);
		};
		window.addEventListener('resize', onViewportChange);
		window.addEventListener('orientationchange', onViewportChange);

		/* the flyout of a group is aligned to its icon (--lm-rail-top is read by CSS) */
		const RAIL_MQ = '(min-width: 1200px)';
		const isRail = function () {
			return document.documentElement.classList.contains('lm-rail') && window.matchMedia(RAIL_MQ).matches;
		};
		const closeRail = function () {
			document.querySelectorAll('.lm-group[data-rail-open]').forEach(function (g) {
				g.removeAttribute('data-rail-open');
			});
		};
		/* close delay for hover flyouts: crossing from the icon to the flyout passes a few pixels of gap,
		   and closing immediately makes the flyout chase the pointer, so it lingers briefly */
		const openRailGroup = function (group, head) {
			closeRail();
			group.style.setProperty('--lm-rail-top', Math.round(head.getBoundingClientRect().top) + 'px');
			group.setAttribute('data-rail-open', '');
		};
		/* in the rail, hovering a group icon opens the child flyout (touch has no hover and still uses click) */
		let railHideTimer = null;
		const cancelRailHide = function () {
			clearTimeout(railHideTimer);
			railHideTimer = null;
		};
		const scheduleRailHide = function (group) {
			cancelRailHide();
			railHideTimer = setTimeout(function () {
				railHideTimer = null;
				if (group.matches(':hover'))
					return;
				const list = group.querySelector('.lm-list');
				if (list && list.matches(':hover'))
					return;
				closeRail();
			}, 180);
		};
		document.addEventListener('click', function (ev) {
			if (!isRail())
				return;
			const el = ev.target;
			if (!el || !el.closest)
				return;
			const head = el.closest('.lm-group-head');
			if (head && head.tagName === 'BUTTON') {
				ev.preventDefault();
				ev.stopPropagation();
				const group = head.parentNode;
				const wasOpen = group.hasAttribute('data-rail-open');
				closeRail();
				if (!wasOpen)
					openRailGroup(group, head);
				return;
			}
			if (!el.closest('.lm-group[data-rail-open]'))
				closeRail();
		}, true);
		/* fallback: an asynchronously rendered select sometimes misses the scan (skipped while zero-width)
		   and the user then gets the native browser list. The wrapper is built on pointer-down and the
		   themed popup takes over at once, so the theme never looks broken. */
		document.addEventListener('mouseover', function (ev) {
			if (!isRail())
				return;
			const el = ev.target;
			if (!el || !el.closest)
				return;
			const group = el.closest('.lm-group');
			if (!group)
				return;
			cancelRailHide();
			const head = group.querySelector('.lm-group-head');
			if (!head || head.tagName !== 'BUTTON')
				return;
			if (!el.closest('.lm-group-head'))
				return;
			if (!group.hasAttribute('data-rail-open'))
				openRailGroup(group, head);
		});
		document.addEventListener('mouseout', function (ev) {
			if (!isRail())
				return;
			const el = ev.target;
			if (!el || !el.closest)
				return;
			const group = el.closest('.lm-group[data-rail-open]');
			if (!group)
				return;
			const to = ev.relatedTarget;
			if (to && group.contains(to))
				return;
			scheduleRailHide(group);
		});
		window.addEventListener('scroll', closeRail, true);

		document.addEventListener('keydown', function (ev) {
			if (ev.key === 'Escape')
				closeAll();
		});

		/* LuCI's dropdown swallows clicks with stopPropagation, so polling applies the "more content" fade state */
		document.addEventListener('mousedown', function (ev) {
			const t = ev.target;
			if (!t || t.tagName !== 'SELECT' || t.dataset.lmSelect)
				return;
			if (t.multiple || t.size > 1)
				return;
			if (t.closest('.cbi-dropdown, .lm-select-wrap'))
				return;
			ev.preventDefault();
			decorate(t);
			const wrap = t.parentNode;
			const btn = (wrap && wrap.classList && wrap.classList.contains('lm-select-wrap'))
				? wrap.querySelector('.lm-select') : null;
			if (btn)
				setTimeout(function () { btn.click(); }, 0);
		}, true);

		/* compatibility patch: on some firmware (ZWRT 25.12 / LuCI 26.351) LuCI's batched RPC never
   returns, which blocks probeSystemFeatures() / probePreloadClasses() during boot and leaves every
   page stuck on "Loading view…". request.post is therefore sent one call at a time (nobatch):
   same semantics, only a few more requests. */
		setInterval(function () {
			document.querySelectorAll('.cbi-dropdown[open] > ul.dropdown').forEach(clampList);
		}, 500);

		if (window.MutationObserver) {
			let timer = null;
			const schedule = function () {
				clearTimeout(timer);
				timer = setTimeout(scan, 120);
			};
			new MutationObserver(function (muts) {
				const hit = muts.some(function (m) {
					if (m.target && m.target.nodeType === 1 && m.target.closest && m.target.closest('#modal_overlay'))
						return true;
					return Array.prototype.some.call(m.addedNodes, function (n) {
						if (n.nodeType !== 1)
							return false;
						return !!(n.id === 'modal_overlay' || (n.closest && n.closest('#modal_overlay')));
					});
				});
				if (hit)
					schedule();
			}).observe(document.body, { childList: true, subtree: true });
		}
	}

	if (document.readyState === 'loading')
		document.addEventListener('DOMContentLoaded', boot);
	else
		boot();
})();

// fall back to the pre-rename key lumen-mode so the user's light/dark choice survives
(function () {
	function patch() {
		if (!window.L || typeof L.require !== 'function')
			return false;
		L.require('request').then(function (Request) {
			if (!Request || Request.__lmNobatch)
				return;
			var orig = Request.post;
			Request.post = function (url, data, opts) {
				var o = {};
				if (opts)
					for (var k in opts)
						o[k] = opts[k];
				o.nobatch = true;
				return orig.call(Request, url, data, o);
			};
			Request.__lmNobatch = true;
		}).catch(function () {});
		return true;
	}
	if (!patch())
		setTimeout(patch, 0);
})();

/* Chromium will not compose LuCI's fixed dialog layer over a page that carries backdrop-filter
   surfaces: #modal_overlay and .modal are inserted, they swallow every click, and nothing is painted.
   Dropping .lm-glass brings the dialog back every single time, so the frost is suspended for as long
   as a dialog is open and restored the moment it closes. The scrim dims the page meanwhile. */
(function () {
	/* stays true for the life of the page once the server has asked for frost, so a wiped class is
	   re-asserted instead of being forgotten after the first dialog */
	let wantGlass = true;

	function sync() {
		const body = document.body;
		if (!body)
			return;
		const open = body.classList.contains('modal-overlay-active');
		const has = body.classList.contains('lm-glass');
		if (open && has)
			body.classList.remove('lm-glass');
		else if (!open && wantGlass && !has)
			body.classList.add('lm-glass');
	}

	function start() {
		wantGlass = document.body.classList.contains('lm-glass');
		sync();
		if (window.MutationObserver)
			new MutationObserver(sync).observe(document.body, { attributes: true, attributeFilter: ['class'] });
	}

	if (document.readyState === 'loading')
		document.addEventListener('DOMContentLoaded', start);
	else
		start();
})();