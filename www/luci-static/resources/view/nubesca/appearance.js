'use strict';
'require view';
'require ui';
'require uci';
'require rpc';

/* Nubesca · appearance (System → Nubesca)
 * Only two backgrounds: admin page and login page. Both slots live in /etc/config/nubesca:
 *   config background 'admin'
 *       option enabled '0'        # on/off
 *       option source  'custom'   # custom = uploaded image, bing = Bing daily image
 *       option dim     '50'       # overlay strength, 5~95
 * Uploads land in /etc/nubesca/<slot>-bg and are served by /cgi-bin/nubesca-bg;
 * Bing goes through /cgi-bin/nubesca-bing (resolve the URL, then 302 to the original image).
 * header.ut renders the background server-side, so one page reload is needed after saving. */

const SLOTS = [
	{ id: 'admin', title: _('管理页背景'), desc: _('显示在所有管理页的侧栏与卡片后面。') },
	{ id: 'login', title: _('登录页背景'), desc: _('显示在登录卡片后面；会话过期重新登录时同样生效。') }
];

/* Theme parameters live in the theme section of the same /etc/config/nubesca:
 *   option primary ''      # six-digit hex accent; empty = the blue from tokens.css
 *   option oncolor ''      # text colour on solid accent fills; empty = derived from luminance
 *   option radius '16'     # card radius baseline, the other radii derive from it
 *   option rail   '264'    # sidebar width
 *   option glass  '0'      # frosted glass on/off
 *   option blur   '14'     # frosted glass blur radius */
const THEME_DEFAULTS = { primary: '', oncolor: '', radius: 16, rail: 264, glass: false, blur: 14 };

const PRESETS = [
	{ c: '#2169eb', n: _('云岫蓝') },
	{ c: '#0e9f8e', n: _('松石青') },
	{ c: '#2e9e5b', n: _('苔绿') },
	{ c: '#c8862b', n: _('琥珀') },
	{ c: '#7c5ce6', n: _('黛紫') },
	{ c: '#d2537a', n: _('胭脂') }
];

function hexRgb(hex) {
	const h = String(hex || '').replace('#', '');
	const m = h.match(/^[0-9a-fA-F]{6}$/);

	if (!m)
		return null;

	return [
		parseInt(h.slice(0, 2), 16),
		parseInt(h.slice(2, 4), 16),
		parseInt(h.slice(4, 6), 16)
	];
}

/* same algorithm as in header.ut: measure luminance first, then pick white or near-black text on the accent fill */
function onColorFor(hex, forced) {
	if (forced)
		return forced;

	const rgb = hexRgb(hex);

	if (!rgb)
		return '';

	const lum = 0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2];

	return lum > 160 ? '#0d1220' : '#ffffff';
}

function rgbToHsl(r, g, b) {
	r /= 255;
	g /= 255;
	b /= 255;

	const max = Math.max(r, g, b);
	const min = Math.min(r, g, b);
	const l = (max + min) / 2;
	let h = 0;
	let s = 0;

	if (max !== min) {
		const d = max - min;
		s = l > 0.5 ? d / (2 - max - min) : d / (max + min);

		if (max === r)
			h = (g - b) / d + (g < b ? 6 : 0);
		else if (max === g)
			h = (b - r) / d + 2;
		else
			h = (r - g) / d + 4;

		h *= 60;
	}

	return [h, s, l];
}

function hueToRgb(p, q, t) {
	if (t < 0)
		t += 1;
	if (t > 1)
		t -= 1;
	if (t < 1 / 6)
		return p + (q - p) * 6 * t;
	if (t < 1 / 2)
		return q;
	if (t < 2 / 3)
		return p + (q - p) * (2 / 3 - t) * 6;
	return p;
}

function hslToRgb(h, s, l) {
	h /= 360;

	if (s === 0) {
		const v = Math.round(l * 255);
		return [v, v, v];
	}

	const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
	const p = 2 * l - q;

	return [
		Math.round(hueToRgb(p, q, h + 1 / 3) * 255),
		Math.round(hueToRgb(p, q, h) * 255),
		Math.round(hueToRgb(p, q, h - 1 / 3) * 255)
	];
}

function lightenRgb(rgb, amount) {
	const hsl = rgbToHsl(rgb[0], rgb[1], rgb[2]);
	return hslToRgb(hsl[0], hsl[1], Math.min(1, hsl[2] + amount));
}

function channelLuminance(v) {
	const c = v / 255;
	return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
}

function rgbLuminance(rgb) {
	return 0.2126 * channelLuminance(rgb[0])
		+ 0.7152 * channelLuminance(rgb[1])
		+ 0.0722 * channelLuminance(rgb[2]);
}

function contrastRatio(a, b) {
	const la = rgbLuminance(a);
	const lb = rgbLuminance(b);
	return (Math.max(la, lb) + 0.05) / (Math.min(la, lb) + 0.05);
}

function darkOnColorFor(rgb, forced) {
	if (forced)
		return forced;

	const dark = [13, 18, 32];
	const white = [255, 255, 255];

	return contrastRatio(rgb, dark) >= contrastRatio(rgb, white) ? '#0d1220' : '#ffffff';
}

function themeCss(t) {
	let css = '';
	const rgb = hexRgb(t.primary);

	if (rgb) {
		const h = t.primary.replace('#', '').toLowerCase();
		const on = onColorFor(t.primary, t.oncolor);
		const darkRgb = lightenRgb(rgb, 0.1);
		const darkH = darkRgb.map(v => v.toString(16).padStart(2, '0')).join('');
		/* saved oncolor is the light-mode derived value; dark mode derives from the lightened accent */
		const darkOn = darkOnColorFor(darkRgb, '');

		css += ':root{--bs-primary:#' + h + ';--bs-primary-rgb:' + rgb.join(', ') + ';'
			+ '--bs-primary-text-emphasis:color-mix(in srgb, #' + h + ' 72%, #000);'
			+ '--bs-primary-bg-subtle:color-mix(in srgb, #' + h + ' 8%, #fff);'
			+ '--bs-primary-border-subtle:color-mix(in srgb, #' + h + ' 20%, #fff);'
			+ '--on-primary-color:' + on + ';}\n'
			+ ':root[data-theme="dark"],:root[data-darkmode="true"]{--bs-primary:#' + darkH + ';'
			+ '--bs-primary-rgb:' + darkRgb.join(', ') + ';'
			+ '--bs-primary-text-emphasis:color-mix(in srgb, #' + h + ' 45%, #fff);'
			+ '--bs-primary-bg-subtle:color-mix(in srgb, #' + h + ' 22%, #0b0e15);'
			+ '--bs-primary-border-subtle:color-mix(in srgb, #' + h + ' 38%, #0b0e15);'
			+ '--on-primary-color:' + darkOn + ';}\n';
	}

	if (t.radius != 16)
		css += ':root{--lm-radius:' + t.radius + 'px;'
			+ '--lm-radius-sm:calc(' + t.radius + 'px * .75);'
			+ '--lm-radius-md:calc(' + t.radius + 'px * .875);'
			+ '--lm-radius-btn:calc(' + t.radius + 'px * .625);'
			+ '--lm-radius-chip:calc(' + t.radius + 'px * .5);'
			+ '--lm-radius-xs:calc(' + t.radius + 'px * .375);'
			+ '--lm-radius-2xs:calc(' + t.radius + 'px * .25);'
			+ '--lm-radius-xl:calc(' + t.radius + 'px * 1.125);}\n';

	if (t.rail != 264)
		css += ':root{--lm-sidebar-w:' + t.rail + 'px;}\n';

	if (t.glass)
		css += ':root{--lm-glass-blur:' + t.blur + 'px;}\n';

	return css;
}

/* the preview writes the page variable table directly, so accent, radius and rail width reflow before saving */
function paintTheme(t) {
	let tag = document.getElementById('lm-theme-vars');

	if (!tag) {
		tag = document.createElement('style');
		tag.id = 'lm-theme-vars';
		document.head.appendChild(tag);
	}

	tag.textContent = themeCss(t);
	document.body.classList.toggle('lm-glass', !!t.glass);
}

const callFileRemove = rpc.declare({
	object: 'file',
	method: 'remove',
	params: [ 'path' ]
});

/* On this LuCI (26.358) uci.js has save() but no commit(): save() only issues
   ubus uci set, which stays staged in /tmp/.uci and never reaches /etc/config.
   Writes therefore go straight through the ubus methods uci.set + uci.commit (both granted in the ACL). */
const callUciSet = rpc.declare({
	object: 'uci',
	method: 'set',
	params: [ 'config', 'section', 'values' ],
	reject: true
});

const callUciCommit = rpc.declare({
	object: 'uci',
	method: 'commit',
	params: [ 'config' ],
	reject: true
});

/* uploads use LuCI's built-in cgi-upload; image delivery uses the theme's own CGI script */
function cgiDir() {
	return String(L.env.cgi_base || '/cgi-bin/luci').replace(/\/luci$/, '');
}

const IMAGE_PATH = (slot) => '/etc/nubesca/' + slot + '-bg';
const IMAGE_URL = (slot) => cgiDir() + '/nubesca-bg?slot=' + slot + '&v=' + Date.now();
/* the bundled default image ships in media/bg: no upload and no network dependency */
const MEDIA = String(L.env.media || '/luci-static/nubesca').replace(/\/$/, '');
const DEFAULT_URL = (slot) => MEDIA + '/bg/' + slot + '.jpg';

function uploadFile(slot, file) {
	const fd = new FormData();

	fd.append('sessionid', rpc.getSessionID());
	fd.append('filename', IMAGE_PATH(slot));
	fd.append('filemode', '644');
	fd.append('filedata', file, file.name);

	return fetch(cgiDir() + '/cgi-upload', {
		method: 'POST',
		body: fd,
		credentials: 'same-origin'
	}).then(function (res) {
		if (!res.ok)
			throw new Error('HTTP ' + res.status);
		return res.json();
	}).then(function (reply) {
		if (!reply || reply.failure)
			throw new Error((reply && reply.failure && reply.failure[1]) || _('上传失败。'));
	});
}

function removeFile(slot) {
	return callFileRemove(IMAGE_PATH(slot)).catch(function () {});
}

return view.extend({
	load: function () {
		return uci.load('nubesca');
	},

	render: function () {
		const state = {};

		SLOTS.forEach(function (slot) {
			state[slot.id] = {
				enabled: uci.get('nubesca', slot.id, 'enabled') === '1',
				source: uci.get('nubesca', slot.id, 'source') || 'default',
				dim: parseInt(uci.get('nubesca', slot.id, 'dim') || '50', 10)
			};
		});

		/* theme parameters and backgrounds share one page: accent / radius / rail width / frosted glass */
		const th = {
			primary: uci.get('nubesca', 'theme', 'primary') || '',
			oncolor: uci.get('nubesca', 'theme', 'oncolor') || '',
			radius: parseInt(uci.get('nubesca', 'theme', 'radius') || '16', 10),
			rail: parseInt(uci.get('nubesca', 'theme', 'rail') || '264', 10),
			glass: uci.get('nubesca', 'theme', 'glass') === '1',
			blur: parseInt(uci.get('nubesca', 'theme', 'blur') || '14', 10)
		};

		state.theme = th;

		/* frosted glass only makes sense when at least one background is enabled: without one the switch
		   is greyed out with a hint and a stored "glass" flag only previews as off, so nobody assumes it works.
		   Conversely, enabling a background here also turns the glass preview on (preview only, saving is
		   still required) so the page does not look unchanged. */
		const glassCtl = { box: null, hint: null, blurRow: null };

		function anyBgEnabled() {
			return !!(state.admin && state.admin.enabled) || !!(state.login && state.login.enabled);
		}

		function syncGlass(autoOn) {
			const on = anyBgEnabled();

			if (glassCtl.box) {
				glassCtl.box.disabled = !on;

				if (!on) {
					glassCtl.box.checked = false;
					th.glass = false;
					if (glassCtl.blurRow)
						glassCtl.blurRow.hidden = true;
					paintTheme(th);
				}
				else if (autoOn && !th.glass) {
					glassCtl.box.checked = true;
					th.glass = true;
					if (glassCtl.blurRow)
						glassCtl.blurRow.hidden = false;
					paintTheme(th);
				}
			}
			if (glassCtl.hint)
				glassCtl.hint.hidden = on;
		}

		/* every row gets a "reset" control so users do not have to remember 16 / 264 / 14 */
		function resetButton(title, fn) {
			return E('button', {
				'class': 'btn cbi-button lm-reset-btn', type: 'button', title: title,
				click: fn
			}, _('恢复默认'));
		}

		function sectionForTheme() {
			const colorInput = E('input', {
				type: 'color',
				value: th.primary || '#2169eb',
				input: function (ev) {
					th.primary = ev.target.value;
					th.oncolor = '';
					paintTheme(th);
					syncColorLabel();
					syncSwatches();
				}
			});

			const colorLabel = E('span', { 'class': 'lm-color-hex' }, th.primary || _('跟随主题默认'));

			function syncColorLabel() {
				colorLabel.textContent = th.primary || _('跟随主题默认');
			}

			const swatches = PRESETS.map(function (p) {
				const b = E('button', {
					type: 'button',
					'class': 'lm-swatch',
					style: '--lm-swatch:' + p.c,
					title: p.n,
					'aria-label': p.n,
					click: function () {
						th.primary = p.c;
						th.oncolor = '';
						colorInput.value = p.c;
						paintTheme(th);
						syncColorLabel();
						syncSwatches();
					}
				}, E('span', {}));

				b.dataset.color = p.c;

				return b;
			});

			function syncSwatches() {
				swatches.forEach(function (b) {
					b.classList.toggle('is-active',
						String(th.primary || '').toLowerCase() === b.dataset.color);
				});
			}

			const resetBtn = E('button', {
				'class': 'btn cbi-button', type: 'button',
				click: function () {
					th.primary = '';
					th.oncolor = '';
					colorInput.value = '#2169eb';
					paintTheme(th);
					syncColorLabel();
					syncSwatches();
				}
			}, _('恢复默认'));

			const radiusVal = E('span', { 'class': 'lm-bg-dimval' }, th.radius + 'px');
			const radiusRange = E('input', {
				type: 'range', min: 0, max: 26, step: 2, value: th.radius,
				input: function (ev) {
					th.radius = parseInt(ev.target.value, 10);
					radiusVal.textContent = th.radius + 'px';
					paintTheme(th);
				}
			});

			const railVal = E('span', { 'class': 'lm-bg-dimval' }, th.rail + 'px');
			const railRange = E('input', {
				type: 'range', min: 200, max: 360, step: 8, value: th.rail,
				input: function (ev) {
					th.rail = parseInt(ev.target.value, 10);
					railVal.textContent = th.rail + 'px';
					paintTheme(th);
				}
			});

			const blurVal = E('span', { 'class': 'lm-bg-dimval' }, th.blur + 'px');
			const blurRange = E('input', {
				type: 'range', min: 4, max: 24, step: 2, value: th.blur,
				input: function (ev) {
					th.blur = parseInt(ev.target.value, 10);
					blurVal.textContent = th.blur + 'px';
					paintTheme(th);
				}
			});

			/* blur strength is invisible on a flat gradient sky, so the sample carries a mountain ridge:
			   the left half is the original, the right half wears the current glass layer and blurs live while dragging */
			const previewImg = (state.admin && state.admin.source === 'bing')
				? cgiDir() + '/nubesca-bing'
				: DEFAULT_URL('admin');
			const glassPreview = E('div', {
				'class': 'lm-glass-preview',
				style: '--lm-preview-img: url("' + previewImg + '")'
			}, [
				E('span', { 'class': 'lm-glass-frost' }),
				E('span', { 'class': 'lm-glass-tag lm-glass-tag-a' }, _('原图')),
				E('span', { 'class': 'lm-glass-tag lm-glass-tag-b' }, _('毛玻璃'))
			]);

			const blurRow = E('div', { 'class': 'cbi-value' }, [
				E('label', { 'class': 'cbi-value-title' }, _('模糊强度')),
				E('div', { 'class': 'cbi-value-field' }, [
					E('div', { 'class': 'lm-bg-dim' }, [
						blurRange, blurVal,
						resetButton(_('模糊强度恢复默认 14px'), function () {
							th.blur = 14;
							blurRange.value = 14;
							blurVal.textContent = '14px';
							paintTheme(th);
						})
					]),
					glassPreview
				])
			]);

			const glassBox = E('input', {
				type: 'checkbox',
				change: function (ev) {
					th.glass = ev.target.checked;
					blurRow.hidden = !th.glass;
					paintTheme(th);
				}
			});

			glassBox.checked = th.glass;
			blurRow.hidden = !th.glass;

			glassCtl.box = glassBox;
			glassCtl.blurRow = blurRow;
			glassCtl.hint = E('div', { 'class': 'cbi-value-description lm-glass-hint', hidden: true },
				_('先在下面启用一张背景图，毛玻璃才有东西可模糊。'));

			syncSwatches();
			syncGlass();

			return E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, _('外观参数')),
				E('p', { 'class': 'cbi-section-descr' },
					_('改完立刻在本页生效，点下方“保存”才写入配置；换浏览器或清缓存都不会丢。')),
				E('div', { 'class': 'cbi-section-node' }, [
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('主色')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('div', { 'class': 'lm-swatches' }, swatches.concat([
								E('label', { 'class': 'lm-swatch lm-swatch-custom', title: _('自定义颜色') }, [
									colorInput,
									E('span', {}, '+')
								])
							])),
							E('div', { 'class': 'lm-color-row' }, [ colorLabel, resetBtn ]),
							E('div', { 'class': 'cbi-value-description' },
								_('只换色相：进度条、选中页签、保存并应用、链接都跟着走；字色按亮度自动选黑或白。'))
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('圆角')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('div', { 'class': 'lm-bg-dim' }, [
								radiusRange, radiusVal,
								resetButton(_('圆角恢复默认 16px'), function () {
									th.radius = 16;
									radiusRange.value = 16;
									radiusVal.textContent = '16px';
									paintTheme(th);
								})
							]),
							E('div', { 'class': 'cbi-value-description' },
								_('以卡片圆角为基准，按钮、输入框、页签按比例一起缩放。'))
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('侧栏宽度')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('div', { 'class': 'lm-bg-dim' }, [
								railRange, railVal,
								resetButton(_('侧栏宽度恢复默认 264px'), function () {
									th.rail = 264;
									railRange.value = 264;
									railVal.textContent = '264px';
									paintTheme(th);
								})
							]),
							E('div', { 'class': 'cbi-value-description' },
								_('只影响桌面端展开的侧栏；手机上的抽屉仍按视口宽度走。'))
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('毛玻璃')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('div', { 'class': 'lm-inline' }, [
								E('label', { 'class': 'lm-check' }, [ glassBox, E('span', {}, _('侧栏、顶栏、标题卡、卡片、操作条做半透明模糊')) ]),
								resetButton(_('毛玻璃恢复默认（关）'), function () {
									th.glass = false;
									glassBox.checked = false;
									blurRow.hidden = true;
									paintTheme(th);
								})
							]),
							glassCtl.hint,
							E('div', { 'class': 'cbi-value-description' },
								_('输入框、下拉、弹层保持不透明，避免糊掉字。'))
						])
					]),
					blurRow
				])
			]);
		}

		function sectionFor(slot) {
			const st = state[slot.id];
			const thumb = E('img', { alt: '', 'class': 'lm-bg-thumb', hidden: true });
			const empty = E('p', { 'class': 'cbi-value-description' }, _('还没有上传图片。'));
			const fileInput = E('input', { type: 'file', accept: 'image/*', style: 'display:none' });
			const pickBtn = E('button', { 'class': 'btn cbi-button', type: 'button' }, _('选择图片…'));
			const dropBtn = E('button', { 'class': 'btn cbi-button-negative', type: 'button', hidden: true }, _('删除'));
			const errBox = E('div', { 'class': 'alert-message warning', hidden: true });

			/* previews follow the source: the default image and Bing resolve to a URL, only uploads care about a file.
			   "Delete" appears only when an upload exists; "Choose image" stays enabled so the source can be switched later. */
			function paintPreview() {
				dropBtn.hidden = !st.hasUpload;

				if (st.source === 'bing') {
					thumb.src = cgiDir() + '/nubesca-bing?t=' + Date.now();
				}
				else if (st.source === 'default' || !st.hasUpload) {
					thumb.src = DEFAULT_URL(slot.id);
				}
				else {
					thumb.src = IMAGE_URL(slot.id);
				}

				thumb.hidden = false;
				empty.hidden = true;
			}

			function refreshPreview() {
				const probe = new Image();

				probe.onload = function () {
					st.hasUpload = true;
					paintPreview();
				};
				probe.onerror = function () {
					st.hasUpload = false;
					paintPreview();
				};
				probe.src = IMAGE_URL(slot.id);
			}

			pickBtn.addEventListener('click', function () {
				errBox.hidden = true;
				fileInput.click();
			});

			fileInput.addEventListener('change', function () {
				const file = fileInput.files && fileInput.files[0];

				fileInput.value = '';

				if (!file)
					return;

				if (!/^image\//.test(file.type || '')) {
					errBox.textContent = _('请选择图片文件。');
					errBox.hidden = false;
					return;
				}

				if (file.size > 8 * 1024 * 1024) {
					errBox.textContent = _('图片大于 8 MB。');
					errBox.hidden = false;
					return;
				}

				pickBtn.disabled = true;
				pickBtn.textContent = _('上传中…');

				uploadFile(slot.id, file).then(function () {
					refreshPreview();
					ui.addNotification(null, E('p', {}, _('图片已上传，点“保存”后生效。')), 'info');
				}).catch(function (err) {
					errBox.textContent = String((err && err.message) || err);
					errBox.hidden = false;
				}).finally(function () {
					pickBtn.disabled = false;
					pickBtn.textContent = _('选择图片…');
				});
			});

			dropBtn.addEventListener('click', function () {
				dropBtn.disabled = true;
				removeFile(slot.id).then(function () {
					refreshPreview();
					ui.addNotification(null, E('p', {}, _('图片已删除。')), 'info');
				}).finally(function () {
					dropBtn.disabled = false;
				});
			});

			const enableBox = E('input', {
				type: 'checkbox',
				change: function (ev) {
					st.enabled = ev.target.checked;
					syncGlass(ev.target.checked);
				}
			});

			/* as above: set boolean attributes on the DOM node, never through E() literals */
			enableBox.checked = st.enabled;

			const optDefault = E('option', { value: 'default' }, _('自带的默认图'));
			const optCustom = E('option', { value: 'custom' }, _('本地上传的图片'));
			const optBing = E('option', { value: 'bing' }, _('Bing 每日图'));

			/* E() cannot take a boolean selected: — it writes the attribute even for false, which made
			   several options "selected" and the browser picks the last one */
			optDefault.selected = !(st.source === 'custom' || st.source === 'bing');
			optCustom.selected = (st.source === 'custom');
			optBing.selected = (st.source === 'bing');

			const sourceSel = E('select', {
				change: function (ev) {
					st.source = ev.target.value;
					paintPreview();
				}
			}, [ optDefault, optCustom, optBing ]);

			const dimVal = E('span', { 'class': 'lm-bg-dimval' }, st.dim + '%');
			const dimRange = E('input', {
				type: 'range', min: 5, max: 95, step: 5, value: st.dim,
				input: function (ev) {
					st.dim = parseInt(ev.target.value, 10);
					dimVal.textContent = ev.target.value + '%';
				}
			});

			refreshPreview();

			return E('div', { 'class': 'cbi-section' }, [
				E('h3', {}, slot.title),
				E('p', { 'class': 'cbi-section-descr' }, slot.desc),
				E('div', { 'class': 'cbi-section-node' }, [
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('启用')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('label', { 'class': 'lm-check' }, [ enableBox, E('span', {}, _('显示这张背景')) ])
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('背景来源')),
						E('div', { 'class': 'cbi-value-field' }, [ sourceSel ])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('背景图片')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('div', { 'class': 'lm-bg-picker' }, [ thumb, empty ]),
							E('div', { 'class': 'lm-bg-tools' }, [ pickBtn, dropBtn, fileInput ]),
							E('div', { 'class': 'cbi-value-description' },
								_('PNG / JPEG / WebP / GIF，最大 8 MB；来源选 Bing 每日图时忽略这里。')),
							errBox
						])
					]),
					E('div', { 'class': 'cbi-value' }, [
						E('label', { 'class': 'cbi-value-title' }, _('遮罩浓度')),
						E('div', { 'class': 'cbi-value-field' }, [
							E('div', { 'class': 'lm-bg-dim' }, [ dimRange, dimVal ]),
							E('div', { 'class': 'cbi-value-description' },
								_('数值越大文字越清楚，越小图片露得越多。'))
						])
					])
				])
			]);
		}

		const cards = [ sectionForTheme() ].concat(SLOTS.map(sectionFor));

		this.state = state;

		return E('div', {}, [
			E('h2', {}, _('Nubesca 外观')),
			E('div', { 'class': 'cbi-map-descr' },
				_('主题参数与背景都走本地配置；只有 Bing 每日图需要联网取一次地址。'))
		].concat(cards));
	},

	handleSave: function () {
		const state = this.state;
		const jobs = SLOTS.map(function (slot) {
			const st = state[slot.id];

			return callUciSet('nubesca', slot.id, {
				enabled: st.enabled ? '1' : '0',
				source: st.source,
				dim: String(st.dim)
			});
		});

		const th = state.theme;

		jobs.push(callUciSet('nubesca', 'theme', {
			primary: th.primary,
			oncolor: th.primary ? onColorFor(th.primary, '') : '',
			radius: String(th.radius),
			rail: String(th.rail),
			glass: th.glass ? '1' : '0',
			blur: String(th.blur)
		}));

		return Promise.all(jobs).then(function () {
			return callUciCommit('nubesca');
		}).then(function () {
			ui.addNotification(null, E('p', {}, _('配置已保存，正在刷新…')), 'info');
			window.setTimeout(function () { location.reload(); }, 700);
		}).catch(function (err) {
			ui.addNotification(null, E('p', {}, _('保存失败：') + String((err && err.message) || err)), 'error');
		});
	}
});
