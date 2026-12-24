/**
 * dsh-workspace-pin — client half.
 *
 * One feature: pin workspaces to the top of the sidebar, mirroring DSH's own
 * session pin:
 *   - a pin button at the right end of each workspace row, like the native
 *     session row: outline pin on hover = 置顶工作区, filled pin always shown while
 *     pinned = click to 取消置顶 (same icons, button class and tooltip as native);
 *   - a "置顶工作区 / 取消置顶工作区" row in the workspace context menu, through
 *     the host context-menu service (same pattern as the native session row);
 *   - newly pinned items lead (native: most recent first);
 *   - the list is kept as a stable partition [pinned..., rest...] — the same rule
 *     as ui-workspace `sectionMembers` — written to the host registry with the
 *     native `workspaces.insertBefore`, so native drag keeps working inside
 *     each block.
 *
 * Workspace rows have no row-action slot, so the button is rendered by one
 * React tree (through the additive `shell.overlay` seat) and portaled into a
 * `display: contents` host appended as the last child of each workspace row.
 * The host has no workspace-pin set, so the pinned id set lives in localStorage.
 */
(() => {
  try {
    window.__ModuleLoader__.load({
      id: "dsh-workspace-pin",
      factory: (require) => {
        var module = { exports: {} };
        var exports = module.exports;
        Object.defineProperty(exports, Symbol.toStringTag, { value: "Module" });

        var react = require("react");
        var reactDom = require("react-dom");
        var ui = (function () {
          try { return require("@deepseek-ai/dsh-client-ui-primitives"); } catch (error) { return {}; }
        })();
        var h = react.createElement;

        var NS = "workspace-pin";
        var STORAGE_KEY = "dsh.workspace-pin.v1";
        var STYLE_ID = "dsh-workspace-pin/style";
        var HOST_CLASS = "dshwp-host";
        var BTN_CLASS = "dshwp-btn";
        var ROW_SELECTOR = '[data-row-key^="workspace:"]';
        var LOG = "[dsh-workspace-pin]";
        var ZH = {
          "menu.pin": "置顶工作区", "menu.unpin": "取消置顶工作区",
          "actions.pin": "置顶工作区", "actions.unpin": "取消置顶",
        };
        var EN = {
          "menu.pin": "Pin workspace", "menu.unpin": "Unpin workspace",
          "actions.pin": "Pin workspace", "actions.unpin": "Unpin",
        };
        var PIN_BODY = "M9.96976 1.70572L13.1554 3.93629L10.9019 8.12317L11.5158 11.605L10.7192 12.7427L2.52767 7.00693L3.3243 5.86922L6.80612 5.25528L9.96976 1.70572Z";
        var PIN_NEEDLE = "M6.05285 9.47511C6.27284 9.16094 6.70586 9.08458 7.02003 9.30457C7.3342 9.52455 7.41055 9.95757 7.19057 10.2717L3.98587 14.4708L3.21223 13.9291L6.05285 9.47511Z";

        var CSS_TEXT = [
          "." + BTN_CLASS + " { display: none !important; margin-left: calc(9px - var(--dsh-sidebar-label-gap, 8px)) !important; }",
          ROW_SELECTOR + ":hover ." + BTN_CLASS + ",",
          ROW_SELECTOR + '[class*="menuOpen"] .' + BTN_CLASS + ",",
          "html[data-input-modality=keyboard] " + ROW_SELECTOR + ":focus-within ." + BTN_CLASS + ",",
          "." + BTN_CLASS + '[data-pinned="true"] { display: inline-flex !important; }',
        ].join("\n");

        // ---------------------------------------------------------------- stores

        /** Pinned workspace ids (persisted), most recently pinned first. */
        function createPinStore() {
          var ids = [];
          try {
            var raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
            if (Array.isArray(raw)) ids = raw.filter(function (x) { return typeof x === "string"; });
          } catch (e) { ids = []; }
          var listeners = new Set();
          var snapshot = new Set(ids);
          function commit(next) {
            ids = next;
            snapshot = new Set(ids);
            try { localStorage.setItem(STORAGE_KEY, JSON.stringify(ids)); } catch (e) { /* quota / private mode */ }
            listeners.forEach(function (l) { l(); });
          }
          return {
            getSnapshot: function () { return snapshot; },
            subscribe: function (l) { listeners.add(l); return function () { listeners.delete(l); }; },
            has: function (id) { return snapshot.has(id); },
            add: function (id) { if (!snapshot.has(id)) commit([id].concat(ids)); },
            remove: function (id) { if (snapshot.has(id)) commit(ids.filter(function (x) { return x !== id; })); },
            retain: function (alive) {
              var next = ids.filter(function (x) { return alive.has(x); });
              if (next.length !== ids.length) commit(next);
            },
          };
        }

        /**
         * Button hosts inside the live workspace rows. Snapshot: array of
         * { id, host, buttonClass } — replaced only when a host appears/disappears.
         */
        function createHostStore() {
          var snapshot = [];
          var listeners = new Set();
          var observer = null;
          var frame = 0;

          function scan() {
            frame = 0;
            var rows = document.querySelectorAll(ROW_SELECTOR);
            var next = [];
            for (var i = 0; i < rows.length; i++) {
              var row = rows[i];
              var id = row.getAttribute("data-row-key").slice("workspace:".length);
              if (id === "") continue; // the "ungrouped" pseudo group
              var host = null;
              for (var c = row.lastElementChild; c !== null; c = c.previousElementSibling) {
                if (c.classList.contains(HOST_CLASS)) { host = c; break; }
              }
              if (host === null) {
                host = document.createElement("span");
                host.className = HOST_CLASS;
                host.style.display = "contents";
                row.appendChild(host);
              } else if (host !== row.lastElementChild) {
                row.appendChild(host); // keep it at the end of the row
              }
              var native = row.querySelector("button[data-context-menu-trigger]");
              next.push({ id: id, host: host, buttonClass: native !== null ? native.className : "" });
            }
            var same = next.length === snapshot.length && next.every(function (e, k) {
              var o = snapshot[k];
              return o.id === e.id && o.host === e.host && (o.buttonClass === e.buttonClass || e.buttonClass === "");
            });
            if (!same) {
              snapshot = next.map(function (e, k) {
                if (e.buttonClass === "" && snapshot[k] !== undefined && snapshot[k].host === e.host) e.buttonClass = snapshot[k].buttonClass;
                return e;
              });
              listeners.forEach(function (l) { l(); });
            }
          }
          function schedule() { if (frame === 0) frame = requestAnimationFrame(scan); }

          return {
            getSnapshot: function () { return snapshot; },
            subscribe: function (l) { listeners.add(l); return function () { listeners.delete(l); }; },
            start: function () {
              observer = new MutationObserver(schedule);
              observer.observe(document.body, { childList: true, subtree: true });
              schedule();
              return function () {
                if (observer !== null) observer.disconnect();
                if (frame !== 0) cancelAnimationFrame(frame);
                var hosts = document.querySelectorAll("." + HOST_CLASS);
                for (var i = 0; i < hosts.length; i++) hosts[i].remove();
                snapshot = [];
                listeners.forEach(function (l) { l(); });
              };
            },
          };
        }

        /** Stable partition, same rule as native session pinning. */
        function desiredOrder(order, pinned) {
          return order.filter(function (id) { return pinned.has(id); })
            .concat(order.filter(function (id) { return !pinned.has(id); }));
        }

        // -------------------------------------------------------------- render

        function PinIcon(props) {
          if (props.pinned && typeof ui.IconPinFillRegular === "function") return h(ui.IconPinFillRegular, { size: 14 });
          if (!props.pinned && typeof ui.IconPinOutlineRegular === "function") return h(ui.IconPinOutlineRegular, { size: 14 });
          return h("svg", { width: 14, height: 14, viewBox: "0 0 16 16", fill: "none", "aria-hidden": "true" },
            h("path", { d: PIN_BODY, fill: props.pinned ? "currentColor" : "none", stroke: "currentColor", strokeLinejoin: "round" }),
            h("path", { d: PIN_NEEDLE, fill: "currentColor" }));
        }

        function PinButton(props) {
          var pinned = props.pinned;
          var button = h("button", {
            type: "button",
            className: (props.buttonClass + " " + BTN_CLASS).trim(),
            "data-pinned": pinned ? "true" : "false",
            "aria-label": props.t(pinned ? "menu.unpin" : "menu.pin"),
            draggable: false,
            onMouseDown: function (e) { e.stopPropagation(); },
            onClick: function (e) {
              e.preventDefault();
              e.stopPropagation();
              props.toggle(props.id);
            },
          }, h(PinIcon, { pinned: pinned }));
          if (typeof ui.Tooltip !== "function") return button;
          return h(ui.Tooltip, {
            label: props.t(pinned ? "actions.unpin" : "actions.pin"),
            side: "bottom",
            align: "end",
            delayMs: 500,
            portal: true,
          }, button);
        }

        function makeOverlay(hosts, pins, t, toggle) {
          return function WorkspacePinButtons() {
            var entries = react.useSyncExternalStore(hosts.subscribe, hosts.getSnapshot);
            var pinned = react.useSyncExternalStore(pins.subscribe, pins.getSnapshot);
            return h(react.Fragment, null, entries.map(function (e) {
              return reactDom.createPortal(h(PinButton, {
                id: e.id,
                pinned: pinned.has(e.id),
                buttonClass: e.buttonClass,
                t: t,
                toggle: toggle,
              }), e.host, e.id);
            }));
          };
        }

        // --------------------------------------------------------------- apply

        var inject = ["contextMenus", "workspaces", "locale", "slots"];

        function apply(ctx) {
          var workspaces = ctx.get("workspaces");
          var list = workspaces.list;
          var pins = createPinStore();
          var hosts = createHostStore();
          var t = ctx.locale.bind(NS);

          ctx.effect(function () { return ctx.locale.register(NS, { zh: ZH, en: EN }); }, "workspace-pin: dictionaries");

          var currentOrder = function () {
            return (list.getSnapshot().items || []).map(function (w) { return w.workspaceId; });
          };
          var ready = function () {
            var s = list.getSnapshot();
            return s.phase === "ready" && s.state !== "loading";
          };

          // ---- keep [pinned..., rest...] in the host registry ----
          var running = false;
          var again = false;
          async function enforce() {
            if (running) { again = true; return; }
            running = true;
            try {
              do {
                again = false;
                if (!ready()) break;
                var order = currentOrder();
                if (order.length > 0) pins.retain(new Set(order));
                var pinned = pins.getSnapshot();
                for (var guard = 0; guard <= order.length; guard++) {
                  var cur = currentOrder();
                  var want = desiredOrder(cur, pinned);
                  var i = 0;
                  while (i < cur.length && cur[i] === want[i]) i++;
                  if (i >= cur.length) break;
                  await workspaces.insertBefore(want[i], cur[i]);
                }
              } while (again);
            } catch (err) {
              console.warn(LOG, "reorder failed:", err);
            } finally {
              running = false;
            }
          }

          async function pin(workspaceId) {
            pins.add(workspaceId);
            var order = currentOrder();
            if (order.length > 0 && order[0] !== workspaceId) {
              try { await workspaces.insertBefore(workspaceId, order[0]); }
              catch (err) { console.warn(LOG, "pin move failed:", err); }
            }
            void enforce();
          }
          function unpin(workspaceId) { pins.remove(workspaceId); }
          function toggle(workspaceId) {
            if (pins.has(workspaceId)) unpin(workspaceId); else void pin(workspaceId);
          }

          ctx.effect(function () {
            var style = document.createElement("style");
            style.id = STYLE_ID;
            style.textContent = CSS_TEXT;
            document.head.appendChild(style);
            var offList = list.subscribe(function () { void enforce(); });
            var offPins = pins.subscribe(function () { void enforce(); });
            var stopHosts = hosts.start();
            void enforce();
            return function () {
              offList();
              offPins();
              stopHosts();
              style.remove();
            };
          }, "workspace-pin: keep pinned on top");

          ctx.slots.inject("shell.overlay", function () {
            return ctx.slots.register({
              name: "shell.overlay",
              id: "workspace-pin",
              order: 30,
            }, makeOverlay(hosts, pins, t, toggle));
          });

          ctx.effect(function () {
            return ctx.contextMenus.register({
              id: "workspace.pin-workspace",
              target: "workspace",
              order: 50,
              observe: function () { return [list, pins, ctx.locale]; },
              resolve: function (target) {
                var id = target && target.workspaceId;
                if (typeof id !== "string") return [];
                var pinned = pins.has(id);
                return [{
                  id: "pin-workspace",
                  label: t(pinned ? "menu.unpin" : "menu.pin"),
                  icon: { key: pinned ? "workspace.unpin" : "workspace.pin" },
                  run: function () { toggle(id); },
                }];
              },
            });
          }, "workspace-pin: menu");
        }

        exports.name = "dsh-workspace-pin";
        exports.inject = inject;
        exports.apply = apply;
        return module.exports;
      },
    });
  } catch (err) {
    console.warn("[dsh-workspace-pin] client half failed to load:", err);
  }
})();
