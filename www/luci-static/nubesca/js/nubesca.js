/* Nubesca · 主题交互：抽屉菜单 / 明暗切换 */
(function () {
	function onReady(fn) {
		if (document.readyState === 'loading')
			document.addEventListener('DOMContentLoaded', fn);
		else
			fn();
	}

	function storedMode() {
		var m = null;
		// 改名前的旧键 lumen-mode 兜底，避免丢用户已选的深浅偏好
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

		/* 切换瞬间盖一层「禁过渡」：主题色是靠 :root 上的自定义属性换的，而按钮/合体控件
		   各自带 0.16~0.2s 的 border-color、box-shadow 过渡。不过这层主要是兜底——
		   实测偶发过一次整页颜色不跟手（属性已换、控件还留旧色），加这两帧强制失效后
		   再没出现过；顺带消掉切换时描边从旧色渐变到新色的那一下抖。 */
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
			/* 抽屉打开时锁住背景滚动：手机上一划就带着页面跑，遮罩也跟着错位 */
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

		/* 顶栏左侧那一个汉堡按钮管两件事（图标与位置各档一致）：
		   ≥1200 —— 侧栏在「完整 / 72px 图标窄条」之间折叠，状态存 localStorage；
		   <1200 —— 打开 / 关闭抽屉侧栏（窄屏没有窄条形态）。 */
		const WIDE_MQ = window.matchMedia('(min-width: 1200px)');
		const RAIL_KEY = 'nubesca-rail';

		function railOn() {
			return document.documentElement.classList.contains('lm-rail');
		}

		/* 提示语随形态变：桌面「收起/展开侧栏」，窄屏「菜单」 */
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
			/* 跨过 1200 时提示语与 aria 要跟着换（窄条状态本身由 CSS 媒体查询控制） */
			if (WIDE_MQ.addEventListener)
				WIDE_MQ.addEventListener('change', syncBurger);
		}

		if (nav) {
			nav.addEventListener('click', function (ev) {
				if (ev.target.closest('a'))
					closeDrawer();
			});
		}

		/* 抽屉手势：左缘 28px 内右滑打开、在抽屉上左滑关闭。
		   不用 'ontouchstart' in window 做门禁 —— 桌面只是收不到 touch 事件、逻辑不会触发，
		   留着还能用合成 TouchEvent 在桌面回归 */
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
				/* 竖向意图优先，避免和页面滚动打架 */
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

		/* 跟随系统时，系统主题变化要实时生效 */
		try {
			window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', function () {
				if (storedMode() === 'auto')
					applyMode('auto');
			});
		} catch (e) {}

		applyMode(storedMode());

		/* 页内标题与顶栏面包屑重复时隐藏，避免同一个名字出现两遍。
		   顶栏面包屑现在是「分组 / 页面」两级（分组由 menu-nubesca.js 填进 .lm-crumb-group），
		   所以这里只比页面名那一截 h1，不能拿整个 .lm-crumb 的文本去比。 */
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

/* Nubesca · 原生 select 换皮
   浏览器内部绘制的 select 弹层无法圆角化，这里在字段内用同名组件替代外观，
   原生 select 保留在 DOM 中，继续承载取值与 change 事件。 */
(function () {
	const CHEV = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"/></svg>';

	/* 弹层挂在 body 上：卡片带 backdrop-filter，会变成 fixed 子元素的包含块并把它裁掉 */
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


	/* LuCI 展开列表时用行内 style 写 max-height 做动画，会盖掉样式表里的限高，
	   这里把过高的列表压回可视高度并允许滚动 */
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

			/* 滚到顶/底后继续滚滚轮会把整页带着滚，页面 scroll 又会收起弹层；
			   在边界上把滚轮吃掉，弹层就不会自己缩回去 */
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

	/* LuCI 自带 cbi-dropdown 的弹层是绝对定位、宽度随内容，窄屏里会从按钮左侧错出去、
	   或者宽出屏幕。展开后先贴齐按钮左缘，右边越界再整体往左推 */
	function alignNative(ul) {
		const btn = ul.parentNode;
		if (!btn || !btn.classList || !btn.classList.contains('cbi-dropdown'))
			return;
		/* 弹层靠 left 相对按钮定位；按钮一旦是 static，left 会落到上层容器上，弹层整体左移 */
		if (getComputedStyle(btn).position === 'static')
			btn.style.position = 'relative';
		ul.style.left = '0px';
		ul.style.right = 'auto';
		const b = btn.getBoundingClientRect();
		const vw = window.innerWidth;
		const max = vw - 16;
		/* 带说明文字的下拉（RA 服务 / DHCPv6 服务 / NDP 代理 这一类，li 里有 .hide-close 标题+说明）
		   若只贴按钮宽度，说明会被挤成三四行甚至截断；给一个更宽的下限，说明一行到两行读完。
		   没有说明文字的下拉仍贴按钮宽度，不动 */
		/* 弹层宽度一律跟按钮同宽（用户明确否定过「带说明就放宽 340」的方案，别再加宽） */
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
		/* LuCI 自己的 cbi-dropdown、已包过壳的都不要二次处理 */
		if (sel.closest('.cbi-dropdown, .lm-select-wrap'))
			return;
		/* 被控件隐藏/宽度为 0 的代理 select 跳过 */
		if (!sel.offsetParent || sel.getBoundingClientRect().width < 24)
			return;

		sel.dataset.lmSelect = '1';

		/* 包壳宽度跟随原生 select 原本的宽度（默认主题里通常是 210px） */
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
				/* 选中项滚到可见位置 */
				const cur = pop.querySelector('li[aria-selected]');
				pop.scrollTop = 0;
				if (cur)
					pop.scrollTop = Math.max(0, cur.offsetTop - pop.clientHeight / 2 + cur.offsetHeight / 2);
			}
		});

		sel.addEventListener('change', function () { sync(sel, wrap); });
		sync(sel, wrap);
	}

	/* 结构判据一次性打成类名存下来，CSS 里不再用 :has()。
	   Safari（iPadOS / iOS）旋转后不会重新求值 :has()，用它做布局判据会一直停在旧结果，
	   表现就是表格卡片化错乱、行内按钮被卡片边缘裁掉。类名只跟 DOM 结构有关、与视口无关，
	   所以旋转后不需要任何强制回流。 */
	function markStructure() {
		document.querySelectorAll('#maincontent, #modal_overlay').forEach(function (root) {
			root.querySelectorAll('.table').forEach(function (t) {
				/* 与原来的 :has(.tr > .td:nth-child(2)):not(:has(.tr > .td:nth-child(3))) 等价：
				   有行带第 2 个 td，且没有任何行带第 3 个 td */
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

				/* 空表占位行（tr.placeholder）只有一格时，把 colspan 补到表头列数，
				   否则真表格里那格只占第一列，「上下左右居中」就只在第一列里居中 */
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
			/* 分页器的空态提示（「没有软件包」）与空表占位行保持同一种观感：
			   前后翻页按钮都禁用时就是空态，打一个类让 CSS 把它也变成斜体灰字 */
			root.querySelectorAll('.pager').forEach(function (p) {
				const prev = p.querySelector('.prev');
				const next = p.querySelector('.next');
				p.classList.toggle('lm-pager-empty', !!(prev && next && prev.disabled && next.disabled));
			});
			/* 只有一行状态文字的分区（如 Vlmcsd 运行状态）：改用类名判据，
			   与上面同样的理由——:has() 在 Safari 旋转后不重算 */
			root.querySelectorAll('.cbi-section').forEach(function (s) {
				const kids = Array.prototype.filter.call(s.children, function (c) {
					return !/^(SCRIPT|STYLE|TEMPLATE)$/.test(c.tagName);
				});
				s.classList.toggle('lm-solo', kids.length === 1 && kids[0].tagName === 'P');
			});
			/* 标题卡后面紧跟说明/段落时，标题不自己收口 */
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

		/* 表格常常是视图加载后再异步填充的（在线主机、租约、进程列表…），
		   而且 LuCI 的 poll 是整表替换：新节点落到文档里的那一帧还没有 lm-* 类，
		   如果等 260ms 防抖后再补，就会出现「没类的样式 → 有类的样式」两帧之差，
		   5 秒一刷就是 5 秒闪一下。
		   markStructure 只读结构、只 toggle classList（不观察 attributes，不会自激），
		   所以直接在观察器回调里同步跑，类总在首帧绘制前就已就位。 */
		let moTimer = null;
		const moTarget = document.getElementById('maincontent');
		if (moTarget && window.MutationObserver) {
			new MutationObserver(function () {
				markStructure();
				clearTimeout(moTimer);
				moTimer = setTimeout(scan, 260);
			}).observe(moTarget, { childList: true, subtree: true });
		}

		/* 下拉是异步展开的：open 属性落下来的时刻不固定，光靠 click 后的定时器会赶不上，
		   直接盯 open 属性的变化，展开瞬间就把「宽弹层」类和渐隐状态按上去 */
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
			/* cbi-dropdown 刚展开时初始化渐隐状态（列表可能是异步重建的，多试几次） */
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
			/* 弹层内部自己滚动时不要收起 */
			const t = ev.target;
			if (t && t.nodeType === 1 && t.classList) {
				if (t.classList.contains('lm-select-pop')) {
					return;
				}
				/* LuCI 自己的 cbi-dropdown 展开列表同样处理 */
				if (t.classList.contains('dropdown') && t.parentNode && t.parentNode.classList.contains('cbi-dropdown')) {
					return;
				}
			}
			closeAll();
		}, true);
		/* 旋转只影响媒体查询，媒体查询本身在旋转时是可靠的（上游 Bootstrap 主题就只靠它）。
		   之前会用强制回流去补 :has()，那是在给错误的选择器打补丁，还会闪。
		   现在布局判据都换成了 lm-* 类，旋转后只要重跑一次标记 + 扫描即可。 */
		let resizeTimer = null;
		const onViewportChange = function () {
			closeAll();
			closeRail();
			/* 桌面档（≥1200）不该留着抽屉状态：否则缩放手势回桌面后背景被锁滚 */
			if (window.innerWidth >= 1200 && body.classList.contains('lm-nav-open'))
				setDrawer(false);
			clearTimeout(resizeTimer);
			resizeTimer = setTimeout(scan, 220);
		};
		window.addEventListener('resize', onViewportChange);
		window.addEventListener('orientationchange', onViewportChange);

		/* 图标窄条侧栏：≥1200 时由 html.lm-rail 决定（logo 下的「‹/›」按钮切换，状态存 localStorage），
		   侧栏只剩分组图标，点图标在图标右侧弹出该分组自己的子项卡片；点别的图标/空白/滚动即收起 */
		const RAIL_MQ = '(min-width: 1200px)';
		const isRail = function () {
			return document.documentElement.classList.contains('lm-rail') && window.matchMedia(RAIL_MQ).matches;
		};
		const closeRail = function () {
			document.querySelectorAll('.lm-group[data-rail-open]').forEach(function (g) {
				g.removeAttribute('data-rail-open');
			});
		};
		/* 打开某个分组的右侧浮层：浮层顶边跟着图标位置走（--lm-rail-top 由 CSS 读取） */
		const openRailGroup = function (group, head) {
			closeRail();
			group.style.setProperty('--lm-rail-top', Math.round(head.getBoundingClientRect().top) + 'px');
			group.setAttribute('data-rail-open', '');
		};
		/* hover 弹出的收起延时：从左侧图标横移到右侧浮层会经过几像素空隙，
		   立即收起会让浮层「追不上鼠标」，所以留一小段宽限 */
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
		/* 窄条里鼠标移到分组图标上即弹出子项浮层（触屏没有 hover，仍靠上面的 click） */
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

		/* 兜底：异步渲染的 select 有时没赶上 scan（当时宽度为 0 被跳过），
		   用户按下去会直接弹浏览器原生列表。这里在按下瞬间补做包壳，
		   并立刻用主题弹层替代，避免「偶尔没有主题样式」。 */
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

		/* LuCI 的 dropdown 点击常被 stopPropagation，靠轮询把「还有内容」的渐隐状态挂上去 */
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

/* 兼容补丁：部分固件（如 ZWRT 25.12 / LuCI 26.351）上 LuCI 的批量 RPC（batching）
   会一直不返回，把 boot 的 probeSystemFeatures() / probePreloadClasses() 挂住，
   表现是所有页面停在「加载视图中…」而不渲染。这里把 request.post 统一改成
   逐条发送（nobatch），语义等价、仅请求数略增。 */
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