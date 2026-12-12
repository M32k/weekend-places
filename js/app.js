(function () {
  "use strict";

  var DATA_URL = "data/places.json";

  var tabsEl = document.getElementById("region-tabs");
  var cardsEl = document.getElementById("cards");
  var summaryEl = document.getElementById("summary");

  var regions = [];
  var places = [];

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function placesOf(region) {
    return places.filter(function (p) { return p.region === region; });
  }

  function hostOf(url) {
    try {
      return new URL(url).hostname.replace(/^(www|m)\./, "");
    } catch (e) {
      return "";
    }
  }

  // 받침 유무에 따라 조사 선택 (예: 서울은 / 제주는)
  function josa(word, withFinal, withoutFinal) {
    var code = word.charCodeAt(word.length - 1) - 0xac00;
    if (code < 0 || code > 11171) return word + withFinal + "(" + withoutFinal + ")";
    return word + (code % 28 ? withFinal : withoutFinal);
  }

  function notice(title, body) {
    var box = el("div", "notice");
    box.appendChild(el("strong", null, title));
    box.appendChild(el("span", null, body));
    return box;
  }

  function renderTabs(selected) {
    tabsEl.textContent = "";
    regions.forEach(function (region) {
      var tab = el("button", "region-tab");
      tab.type = "button";
      tab.setAttribute("role", "tab");
      tab.setAttribute("aria-selected", String(region === selected));
      tab.setAttribute("aria-controls", "cards");
      tab.tabIndex = region === selected ? 0 : -1;
      tab.dataset.region = region;
      tab.appendChild(document.createTextNode(region));
      tab.appendChild(el("span", "region-count", String(placesOf(region).length)));
      tabsEl.appendChild(tab);
    });
  }

  function renderCards(region) {
    var list = placesOf(region);
    cardsEl.textContent = "";

    if (list.length === 0) {
      summaryEl.textContent = "";
      cardsEl.appendChild(notice(josa(region, "은", "는") + " 아직 준비 중이에요", "곧 갈 만한 곳을 채워 넣을게요."));
      return;
    }

    summaryEl.textContent = "";
    var strong = el("strong", null, region);
    summaryEl.appendChild(strong);
    summaryEl.appendChild(document.createTextNode("에서 갈 만한 곳 " + list.length + "곳"));

    list.forEach(function (p) {
      var card = el("article", "card");
      card.appendChild(el("span", "card-kind", p.kind));
      card.appendChild(el("h2", "card-name", p.name));
      card.appendChild(el("p", "card-desc", p.desc));
      if (p.source) {
        var link = el("a", "card-source", "참고 자료 · " + hostOf(p.source));
        link.href = p.source;
        link.target = "_blank";
        link.rel = "noopener noreferrer";
        card.appendChild(link);
      }
      cardsEl.appendChild(card);
    });
  }

  function select(region, focus) {
    if (regions.indexOf(region) === -1) region = regions[0];
    renderTabs(region);
    renderCards(region);
    if (focus) {
      var active = tabsEl.querySelector('[aria-selected="true"]');
      if (active) active.focus();
    }
    var hash = "#" + encodeURIComponent(region);
    if (location.hash !== hash) history.replaceState(null, "", hash);
  }

  function currentFromHash() {
    try {
      return decodeURIComponent(location.hash.slice(1));
    } catch (e) {
      return "";
    }
  }

  tabsEl.addEventListener("click", function (e) {
    var tab = e.target.closest(".region-tab");
    if (tab) select(tab.dataset.region, true);
  });

  // 좌우 화살표로 지역 이동
  tabsEl.addEventListener("keydown", function (e) {
    var keys = { ArrowRight: 1, ArrowLeft: -1, Home: "first", End: "last" };
    if (!(e.key in keys)) return;
    e.preventDefault();
    var now = regions.indexOf(currentFromHash());
    var next;
    if (keys[e.key] === "first") next = 0;
    else if (keys[e.key] === "last") next = regions.length - 1;
    else next = (now + keys[e.key] + regions.length) % regions.length;
    select(regions[next], true);
  });

  window.addEventListener("hashchange", function () {
    select(currentFromHash());
  });

  fetch(DATA_URL)
    .then(function (res) {
      if (!res.ok) throw new Error("HTTP " + res.status);
      return res.json();
    })
    .then(function (data) {
      regions = Array.isArray(data.regions) ? data.regions : [];
      places = Array.isArray(data.places) ? data.places : [];
      if (regions.length === 0) {
        cardsEl.appendChild(notice("지역 정보가 없어요", "data/places.json의 regions를 확인해 주세요."));
        return;
      }
      select(currentFromHash());
    })
    .catch(function () {
      cardsEl.textContent = "";
      cardsEl.appendChild(notice(
        "여행지 정보를 불러오지 못했어요",
        "파일을 직접 열었다면 로컬 웹 서버로 열어 주세요. (예: python3 -m http.server)"
      ));
    });
})();
