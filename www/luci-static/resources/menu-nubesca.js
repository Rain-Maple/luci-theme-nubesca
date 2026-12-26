/* Nubesca · sidebar menu (plain script plus an mtime cache-buster instead of module caching)
 * - the top-level root node is resolved automatically (URLs are correct with and without the admin scope)
 * - groups collapse, the current path expands and is highlighted
 * - sibling pages of the current page render as tabs above the content
 */
(function () {
	'use strict';

	/* LuCI's L is a global lexical binding and not necessarily on window, so resolve it lazily */
	var LG = null;

	function resolveL() {
		try {
			if (typeof L !== 'undefined' && L && L.env)
				return L;
		} catch (e) {}
		return window.L || null;
	}

	function childList(node) {
		var kids = (node && node.children) ? node.children : {};

		return Object.keys(kids)
			.filter(function (k) { return k !== 'logout'; })
			.map(function (k) {
				var n = kids[k];
				if (n && !n.name)
					n.name = k;
				return n;
			})
			.filter(function (n) {
				return n && n.name && n.title && n.satisfied !== false;
			})
			.sort(function (a, b) {
				var oa = (a.order == null) ? 1000 : a.order;
				var ob = (b.order == null) ? 1000 : b.order;
				return oa - ob;
			});
	}

	/* the top-level node is only a firstchild shell (the admin scope); drill down to the real module list */
	function topItems(tree) {
		var node = tree;
		var guard = 0;

		while (node && guard++ < 8) {
			var kids = childList(node);
			if (kids.length > 1)
				return kids;

			var raw = (node.children && Object.keys(node.children)) || [];
			if (raw.length !== 1)
				return kids;

			var next = node.children[raw[0]];
			/* keep drilling only through shell nodes (no title, has firstchild) */
			if (next && !next.title && kids.length === 0) {
				node = next;
				continue;
			}

			return kids;
		}

		return [];
	}

	/* walk the menu tree along the dispatch path */
	function walk(tree, path) {
		var node = tree;

		for (var i = 0; i < path.length; i++) {
			node = node && node.children ? node.children[path[i]] : null;
			if (!node)
				return null;
		}

		return node;
	}

	function isPrefix(path, prefix) {
		if (!prefix.length || prefix.length > path.length)
			return false;
		for (var i = 0; i < prefix.length; i++) {
			if (path[i] !== prefix[i])
				return false;
		}
		return true;
	}

	/* top-level group icons (inline SVG, stroke 1.7 to match the theme icons, no external assets) */
	var ICONS = {
		status: '<circle cx="12" cy="12" r="8.4"/><path d="M12 7.6V12l3.1 1.9"/>',
		system: '<rect x="4" y="4" width="16" height="16" rx="3"/><path d="M9.2 9.2h5.6v5.6H9.2z"/><path d="M9.2 2.6v1.4M14.8 2.6v1.4M9.2 20v1.4M14.8 20v1.4M2.6 9.2H4M2.6 14.8H4M20 9.2h1.4M20 14.8h1.4"/>',
		services: '<rect x="3.2" y="4" width="17.6" height="7" rx="2.2"/><rect x="3.2" y="13" width="17.6" height="7" rx="2.2"/><path d="M7.2 7.5h.01M7.2 16.5h.01"/>',
		network: '<circle cx="12" cy="12" r="8.6"/><path d="M3.5 12h17"/><path d="M12 3.4c2.3 2.4 3.5 5.4 3.5 8.6s-1.2 6.2-3.5 8.6c-2.3-2.4-3.5-5.4-3.5-8.6S9.7 5.8 12 3.4z"/>',
		nas: '<rect x="3.2" y="4" width="17.6" height="16" rx="2.4"/><path d="M3.2 10h17.6"/><path d="M7.4 7h.01M7.4 13.4h.01"/>',
		vpn: '<path d="M12 3.2 5 5.9v5.5c0 4.2 2.9 7.4 7 9.4 4.1-2 7-5.2 7-9.4V5.9z"/><path d="M9.6 11.8l1.8 1.8 3.2-3.4"/>'
	};

	function iconNode(name, title) {
		var key = String(name || '').toLowerCase();
		var path = ICONS[key];

		if (!path) {
			var t = String(title || '');
			if (/状态|概览/.test(t)) path = ICONS.status;
			else if (/系统/.test(t)) path = ICONS.system;
			else if (/服务/.test(t)) path = ICONS.services;
			else if (/网络/.test(t)) path = ICONS.network;
			else if (/存储|NAS/i.test(t)) path = ICONS.nas;
			else if (/VPN/i.test(t)) path = ICONS.vpn;
			else path = '<circle cx="12" cy="12" r="2.2"/><path d="M4.5 12h3M16.5 12h3"/>';
		}

		var span = E('span', { 'class': 'lm-group-ico', 'aria-hidden': 'true' });
		span.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + path + '</svg>';

		return span;
	}

	function renderMenus(ui) {
		var nav = document.querySelector('#nubesca-nav');
		if (!nav)
			return;

		var path = (LG.env && LG.env.dispatchpath) || [];

		ui.menu.load().then(function (tree) {
			nav.innerHTML = '';

			var items = topItems(tree);

			/* with a single top-level shell (admin), flatten it into module groups */
			if (items.length === 1) {
				var kids = childList(items[0]);
				if (kids.length > 1)
					items = kids;
			}

			/* offset between the menu root and the real dispatch path, used to build correct URLs */
			var names = items.map(function (n) { return n.name; });
			var rootPrefix = (path.length && names.indexOf(path[0]) < 0) ? [path[0]] : [];

			items.forEach(function (item) {
				var kids = childList(item);
				var self = rootPrefix.concat([item.name]);
				var active = isPrefix(path, self);
				var group = E('li', { 'class': 'lm-group' + (active ? ' is-open' : '') });
				var head;

				if (kids.length) {
					head = E('button', {
						'type': 'button',
						'class': 'lm-group-head',
						'aria-expanded': active ? 'true' : 'false'
					}, [
						iconNode(item.name, item.title),
						E('span', { 'class': 'lm-group-txt' }, _(item.title)),
						E('span', { 'class': 'lm-chev' })
					]);

					head.addEventListener('click', function () {
						var willOpen = !group.classList.contains('is-open');

						/* accordion: opening one group closes the others */
						Array.prototype.forEach.call(nav.querySelectorAll('.lm-group.is-open'), function (other) {
							if (other === group)
								return;
							other.classList.remove('is-open');
							var otherHead = other.querySelector('.lm-group-head');
							if (otherHead)
								otherHead.setAttribute('aria-expanded', 'false');
						});

						group.classList.toggle('is-open', willOpen);
						head.setAttribute('aria-expanded', willOpen ? 'true' : 'false');
					});
				}
				else {
					head = E('a', {
						'class': 'lm-group-head' + (active ? ' is-current' : ''),
						'href': LG.url(self.join('/'))
					}, [
						iconNode(item.name, item.title),
						E('span', { 'class': 'lm-group-txt' }, _(item.title))
					]);
				}

				group.appendChild(head);

				if (kids.length) {
					var list = E('ul', { 'class': 'lm-list' });

					kids.forEach(function (kid) {
						var kidPath = self.concat([kid.name]);
						var kidKids = childList(kid);
						var kidActive = isPrefix(path, kidPath);

						list.appendChild(E('li', {}, [
							E('a', {
								'href': LG.url(kidPath.join('/')),
								'class': kidActive ? 'is-active' : ''
							}, [ _(kid.title) ])
						]));
					});

					group.appendChild(list);
				}

				nav.appendChild(group);
			});

			renderTabs(tree, path);
		}).catch(function (e) {
			if (window.console)
				console.error('[nubesca] menu render failed:', e);
		});
	}

	/* only render child-page tabs of the current page (system log, kernel log); the module-level row duplicates the sidebar and stays hidden */
	function renderTabs(tree, path) {
		var box = document.querySelector('#nubesca-tabs');
		if (!box || path.length < 4) {
			if (box)
				box.innerHTML = '';
			return;
		}

		var pageNode = walk(tree, path.slice(0, 3));
		var pageKids = childList(pageNode);

		box.innerHTML = '';

		if (pageKids.length > 1) {
			var sub = E('ul', { 'class': 'lm-tablist lm-tablist-sub' });
			var subCurrent = path[3];

			pageKids.forEach(function (kid) {
				sub.appendChild(E('li', { 'class': kid.name === subCurrent ? 'is-active' : '' }, [
					E('a', { 'href': LG.url(path.slice(0, 3).concat([kid.name]).join('/')) }, [ _(kid.title) ])
				]));
			});

			box.appendChild(sub);
		}
	}

	function boot(attempt) {
		attempt = attempt || 0;
		LG = LG || resolveL();

		if (!LG) {
			if (attempt < 120)
				setTimeout(function () { boot(attempt + 1); }, 50);
			return;
		}

		LG.require('ui').then(function (ui) {
			renderMenus(ui);
		});
	}

	boot();
})();

