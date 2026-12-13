/*
File Name: interaction.js
Creator: Victor S. (DatJavaClass)
Associated Files: store.js, player.js, main.js
Exposed Vars: none
Exposed Funcs: playerProxy, addProxyButton, registerPlayerInteraction
Desc: Player access to proxies. Players may view a proxy token and double click it to open its dialog, through libWrapper when present and a prototype patch when not. Proxy sheets and Item Piles windows get a Reputations header button. Item Piles keeps its own double click.
*/
import { MODULE } from "./store.js";
import { openProxy, proxyChoices } from "./player.js";

export function playerProxy(actor) {
  return !game.user.isGM && proxyChoices(actor).length > 0;
}

export function addProxyButton(app, actor, buttons) {
  if (!playerProxy(actor) || buttons.some(button => button.class === "vr-ledger")) return; // no proxy or button exists, skip

  buttons.unshift({ label: "Reputations", class: "vr-ledger", icon: "fas fa-book-open", onclick: async () => {
    const interaction = await openProxy(actor);
    if (interaction) await app.close(); // opened interaction closes the sheet

    return interaction;
  } });
}

function directProxy(token) {
  if (!playerProxy(token.actor) || token.document.hidden || !token.isVisible) return false; // hidden, unseen or non proxy declines

  return !(game.modules.get("item-piles")?.active && game.itempiles?.API?.isValidItemPile(token.document)); // Item Piles keeps its own double click
}

export function registerPlayerInteraction() {
  const wrappers = {
    _canView(wrapped, ...args) { // Players may view unowned proxies
      return directProxy(this) || wrapped(...args);
    },

    _onClickLeft2(wrapped, ...args) { // Double click opens the proxy dialog
      return directProxy(this) ? openProxy(this.actor) : wrapped(...args);
    }
  };

  for (const [method, wrapper] of Object.entries(wrappers)) { // libWrapper when present, manual prototype patch otherwise
    if (globalThis.libWrapper) libWrapper.register(MODULE, `CONFIG.Token.objectClass.prototype.${method}`, wrapper, "MIXED"); // Wrapped, else prototype patched
    else { // no libWrapper, patch prototype
      const prototype = CONFIG.Token.objectClass.prototype, original = prototype[method];

      prototype[method] = function (...args) {
        return wrapper.call(this, original.bind(this), ...args);
      };
    }
  }
}

Hooks.on("item-piles-openInterface", (app, actor) => { // Adds the proxy button to Item Piles interfaces
  if (game.user.isGM || app._vrProxyHeader) return; // GM or patched header skips

  const original = app._getHeaderButtons;

  app._getHeaderButtons = function (...args) {
    const buttons = original.apply(this, args);

    addProxyButton(this, actor, buttons);

    return buttons;
  };
  app._vrProxyHeader = true;
});
