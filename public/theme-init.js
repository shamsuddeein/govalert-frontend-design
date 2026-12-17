// Theme init before first paint (avoids dark/light flash).
// External file instead of an inline script so CSP does not need to allow
// this specific inline block.
(function () {
  try {
    var t = localStorage.getItem("theme");
    if (t === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  } catch (e) {
    document.documentElement.classList.remove("dark");
  }
})();
