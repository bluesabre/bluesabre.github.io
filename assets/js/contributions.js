// Project Contributions dialogs (_includes/project-contributions.html).
// The native <dialog> handles the focus trap, Esc and the top layer; this adds
// opening from the card buttons, backdrop clicks and the screenshot gallery.
(function () {
  "use strict";

  function setupGallery(dialog) {
    var frame = dialog.querySelector(".contrib-frame");
    if (!frame) return function () {};
    var shots = frame.querySelectorAll("img");
    var caption = dialog.querySelector(".contrib-caption");
    var dots = dialog.querySelectorAll("[data-contrib-dot]");
    var current = 0;

    function show(i) {
      var n = shots.length;
      current = ((i % n) + n) % n;
      for (var j = 0; j < n; j++) {
        shots[j].hidden = j !== current;
        if (dots[j]) {
          if (j === current) dots[j].setAttribute("aria-current", "true");
          else dots[j].removeAttribute("aria-current");
        }
      }
      if (caption) caption.textContent = shots[current].getAttribute("data-caption");
    }

    if (shots.length > 1) {
      dialog.querySelector("[data-contrib-prev]").addEventListener("click", function () { show(current - 1); });
      dialog.querySelector("[data-contrib-next]").addEventListener("click", function () { show(current + 1); });
      dots.forEach(function (dot) {
        dot.addEventListener("click", function () { show(Number(dot.getAttribute("data-contrib-dot"))); });
      });

      dialog.querySelector(".contrib-gallery").addEventListener("keydown", function (e) {
        if (e.key === "ArrowLeft") { show(current - 1); e.preventDefault(); }
        else if (e.key === "ArrowRight") { show(current + 1); e.preventDefault(); }
      });

      var startX = null;
      frame.addEventListener("touchstart", function (e) {
        startX = e.touches.length === 1 ? e.touches[0].clientX : null;
      }, { passive: true });
      frame.addEventListener("touchend", function (e) {
        if (startX === null) return;
        var dx = e.changedTouches[0].clientX - startX;
        startX = null;
        if (Math.abs(dx) > 40) show(dx < 0 ? current + 1 : current - 1);
      });
    }

    return function reset() { show(0); };
  }

  document.querySelectorAll("[data-contrib-open]").forEach(function (button) {
    var dialog = document.getElementById(button.getAttribute("data-contrib-open"));
    if (!dialog || typeof dialog.showModal !== "function") return;

    var resetGallery = setupGallery(dialog);
    button.hidden = false;

    button.addEventListener("click", function () {
      resetGallery();
      dialog.showModal();
      var list = dialog.querySelector(".contrib-list");
      if (list) list.scrollTop = 0;
      var body = dialog.querySelector(".contrib-body");
      if (body) body.scrollTop = 0;
    });

    dialog.querySelector("[data-contrib-close]").addEventListener("click", function () {
      dialog.close();
    });

    // A click on the dialog element itself (not its contents) is on the backdrop.
    dialog.addEventListener("click", function (e) {
      if (e.target === dialog) dialog.close();
    });

    // Links to another card on this page (#catfish) close the dialog first.
    dialog.addEventListener("click", function (e) {
      var a = e.target.closest('a[href^="#"]');
      if (a) { dialog.returnFocusTo = document.getElementById(a.getAttribute("href").slice(1)); dialog.close(); }
    });

    dialog.addEventListener("close", function () {
      var target = dialog.returnFocusTo;
      dialog.returnFocusTo = null;
      if (target) {
        target.setAttribute("tabindex", "-1");
        target.focus();
      } else {
        button.focus();
      }
    });
  });
})();
