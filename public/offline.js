(function () {
  function syncTheme() {
    try {
      if (localStorage.getItem("theme") === "dark") {
        document.documentElement.classList.add("dark");
      } else {
        document.documentElement.classList.remove("dark");
      }
    } catch {
      document.documentElement.classList.remove("dark");
    }
  }

  function showStatusMessage(container, message) {
    container.textContent = "";
    var box = document.createElement("div");
    box.className = "empty-cache";
    box.textContent = message;
    container.appendChild(box);
  }

  function formatRouteLabel(pathname) {
    if (pathname === "/") {
      return {
        title: "RecruitmentAlert Homepage",
        sub: "Saved overview of latest recruitment notices",
      };
    }
    if (pathname === "/jobs") {
      return {
        title: "Jobs Directory",
        sub: "Saved Nigerian public-sector recruitment listings",
      };
    }
    if (pathname === "/agencies") {
      return {
        title: "Agencies Directory",
        sub: "Saved Nigerian agency portals & verification directory",
      };
    }
    if (pathname === "/blog") {
      return {
        title: "Guides & Scam Alerts",
        sub: "Saved recruitment guides and fraud warnings",
      };
    }
    if (pathname === "/verification") {
      return {
        title: "Verification Methodology",
        sub: "How RecruitmentAlert checks official notices",
      };
    }
    if (pathname === "/faq") {
      return {
        title: "Frequently Asked Questions",
        sub: "Saved answers about RecruitmentAlert",
      };
    }

    var section = "Saved page";
    var clean = pathname;
    if (pathname.indexOf("/jobs/") === 0) {
      section = "Saved job listing";
      clean = pathname.replace(/^\/jobs\//, "");
    } else if (pathname.indexOf("/blog/") === 0) {
      section = "Saved guide article";
      clean = pathname.replace(/^\/blog\//, "");
    } else if (pathname.indexOf("/agencies/") === 0) {
      section = "Saved agency profile";
      clean = pathname.replace(/^\/agencies\//, "");
    } else {
      clean = pathname.replace(/^\//, "");
    }

    var decoded = clean;
    try {
      decoded = decodeURIComponent(clean);
    } catch {
      decoded = clean;
    }

    var words = decoded
      .replace(/[-_/]+/g, " ")
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .map(function (w) {
        if (/^\d+ga$/i.test(w) || /^[0-9]{4}$/.test(w)) return w.toUpperCase();
        return w.charAt(0).toUpperCase() + w.slice(1);
      })
      .join(" ");

    return {
      title: words || pathname,
      sub: section + " · Cached on this device",
    };
  }

  async function loadCachedPages() {
    var container = document.getElementById("cached-pages-container");
    if (!container) return;
    if (!("caches" in window)) {
      showStatusMessage(
        container,
        "Offline page storage is not available in this browser. Reconnect to load listings.",
      );
      return;
    }

    try {
      var cacheNames = await caches.keys();
      var pageCacheName = cacheNames.find(function (c) {
        return c.indexOf("recruitmentalert-pages") !== -1 || c.indexOf("govalert-pages") !== -1;
      });
      if (!pageCacheName) {
        showStatusMessage(
          container,
          "No pages have been saved for offline reading yet. Pages you browse while online are stored here automatically.",
        );
        return;
      }

      var cache = await caches.open(pageCacheName);
      var requests = await cache.keys();
      var seen = new Set();
      var items = [];
      for (var i = 0; i < requests.length; i++) {
        var url = new URL(requests[i].url);
        if (url.origin !== window.location.origin) continue;
        if (
          /^\/(admin|login|dashboard|sign-in|register|forgot-password|unsubscribe)(\/|$)/.test(
            url.pathname,
          )
        ) {
          continue;
        }
        if (url.searchParams.has("preview") || url.searchParams.has("preview_token")) {
          continue;
        }
        if (seen.has(url.pathname)) continue;
        seen.add(url.pathname);
        items.push(url.pathname);
      }

      if (items.length === 0) {
        showStatusMessage(
          container,
          "No pages have been saved on this device yet. Browse while online and visited pages will remain available offline.",
        );
        return;
      }

      var rank = { "/": 0, "/jobs": 1, "/agencies": 2, "/blog": 3 };
      items.sort(function (a, b) {
        var ra = Object.prototype.hasOwnProperty.call(rank, a) ? rank[a] : 10;
        var rb = Object.prototype.hasOwnProperty.call(rank, b) ? rank[b] : 10;
        return ra - rb;
      });

      container.textContent = "";
      for (var j = 0; j < items.length; j++) {
        var path = items[j];
        var meta = formatRouteLabel(path);
        var link = document.createElement("a");
        link.setAttribute("href", path);
        link.className = "cached-item";

        var left = document.createElement("div");
        var titleEl = document.createElement("div");
        titleEl.className = "item-title";
        titleEl.textContent = meta.title;

        var subEl = document.createElement("div");
        subEl.className = "item-sub";
        subEl.textContent = meta.sub;

        left.appendChild(titleEl);
        left.appendChild(subEl);

        var cta = document.createElement("span");
        cta.className = "item-cta";
        cta.textContent = "Open \u2192";

        link.appendChild(left);
        link.appendChild(cta);
        container.appendChild(link);
      }
    } catch {
      showStatusMessage(
        container,
        "Unable to inspect saved offline pages right now. Tap Retry Connection once your network returns.",
      );
    }
  }

  function initOfflinePage() {
    syncTheme();
    var retryBtn = document.getElementById("retry-connection-btn");
    if (retryBtn) {
      retryBtn.addEventListener("click", function () {
        window.location.reload();
      });
    }
    loadCachedPages();
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initOfflinePage);
  } else {
    initOfflinePage();
  }
})();
