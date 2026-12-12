(function () {
  "use strict";

  var DATA_URL = "data/places.json";

  // 종류(kind) → 색 묶음. 카드·지도 마커·범례가 모두 이 표를 따른다.
  var CATEGORIES = {
    history: { label: "역사", color: "var(--cat-history)", kinds: ["궁궐", "유적", "누각", "한옥", "사찰"] },
    sea:     { label: "바다", color: "var(--cat-sea)",     kinds: ["바다", "해안"] },
    nature:  { label: "자연", color: "var(--cat-nature)",  kinds: ["산"] },
    culture: { label: "문화", color: "var(--cat-culture)", kinds: ["박물관"] },
    city:    { label: "도시", color: "var(--cat-city)",    kinds: ["전망대", "마을"] }
  };
  var CATEGORY_ORDER = ["history", "sea", "nature", "culture", "city"];
  var FALLBACK_CATEGORY = { label: "기타", color: "var(--blue-600)" };

  // 장소가 없는 지역에서 지도를 비출 위치
  var REGION_VIEW = {
    "서울": [37.5665, 126.978, 11],
    "부산": [35.1379, 129.0756, 11],
    "강릉": [37.7519, 128.8761, 11],
    "제주": [33.3846, 126.5535, 9]
  };
  var KOREA_VIEW = [36.4, 127.9, 7];

  var tabsEl = document.getElementById("region-tabs");
  var cardsEl = document.getElementById("cards");
  var summaryEl = document.getElementById("summary");
  var legendEl = document.getElementById("legend");
  var mapEl = document.getElementById("map");

  var regions = [];
  var places = [];
  var current = null;

  var map = null;
  var markerLayer = null;
  var markers = [];   // 현재 지역의 마커 (카드 순서와 같음)

  /* ---------- 작은 도우미 ---------- */

  function el(tag, className, text) {
    var node = document.createElement(tag);
    if (className) node.className = className;
    if (text != null) node.textContent = text;
    return node;
  }

  function categoryOf(kind) {
    for (var i = 0; i < CATEGORY_ORDER.length; i++) {
      var cat = CATEGORIES[CATEGORY_ORDER[i]];
      if (cat.kinds.indexOf(kind) !== -1) return cat;
    }
    return FALLBACK_CATEGORY;
  }

  function placesOf(region) {
    return places.filter(function (p) { return p.region === region; });
  }

  function hasCoords(p) {
    return typeof p.lat === "number" && typeof p.lng === "number";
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

  /* ---------- 지도 ---------- */

  function initMap() {
    if (typeof L === "undefined") {
      mapEl.appendChild(notice("지도를 불러오지 못했어요", "인터넷 연결을 확인해 주세요. 카드는 그대로 볼 수 있어요."));
      return;
    }
    map = L.map(mapEl, { scrollWheelZoom: false, zoomControl: true });
    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      maxZoom: 18,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> 기여자'
    }).addTo(map);
    markerLayer = L.layerGroup().addTo(map);
    map.setView([KOREA_VIEW[0], KOREA_VIEW[1]], KOREA_VIEW[2]);
  }

  function popupContent(p, cat) {
    var box = el("div");
    box.style.setProperty("--cat", cat.color);
    box.appendChild(el("span", "popup-name", p.name));
    box.appendChild(el("span", "popup-kind", p.kind));
    return box;
  }

  function renderMarkers(region, list) {
    markers = [];
    if (!map) return;
    markerLayer.clearLayers();

    var bounds = [];
    list.forEach(function (p, i) {
      if (!hasCoords(p)) { markers.push(null); return; }
      var cat = categoryOf(p.kind);
      var icon = L.divIcon({
        className: "",
        html: '<div class="pin" style="--cat:' + cat.color + '">' + (i + 1) + "</div>",
        iconSize: [28, 28],
        iconAnchor: [14, 14],
        popupAnchor: [0, -14]
      });
      var marker = L.marker([p.lat, p.lng], { icon: icon, title: p.name, alt: p.name })
        .bindPopup(popupContent(p, cat))
        .on("click", function () { activate(i, { from: "map" }); })
        .addTo(markerLayer);
      markers.push(marker);
      bounds.push([p.lat, p.lng]);
    });

    if (bounds.length) {
      map.fitBounds(bounds, { padding: [40, 40], maxZoom: 14 });
    } else {
      var v = REGION_VIEW[region] || KOREA_VIEW;
      map.setView([v[0], v[1]], v[2]);
    }
  }

  /* ---------- 카드 · 지도 연결 ---------- */

  function activate(index, opts) {
    opts = opts || {};
    var cards = cardsEl.querySelectorAll(".card");
    cards.forEach(function (c, i) { c.classList.toggle("is-active", i === index); });

    markers.forEach(function (m, i) {
      if (!m) return;
      var pin = m.getElement() && m.getElement().querySelector(".pin");
      if (pin) pin.classList.toggle("is-active", i === index);
      m.setZIndexOffset(i === index ? 1000 : 0);
    });

    var marker = markers[index];
    if (opts.from === "card" && marker && map) {
      map.flyTo(marker.getLatLng(), Math.max(map.getZoom(), 14), { duration: 0.6 });
      marker.openPopup();
    }
    if (opts.from === "map" && cards[index]) {
      cards[index].scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }

  /* ---------- 화면 그리기 ---------- */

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

  function renderLegend(list) {
    legendEl.textContent = "";
    CATEGORY_ORDER.forEach(function (key) {
      var cat = CATEGORIES[key];
      var count = list.filter(function (p) { return categoryOf(p.kind) === cat; }).length;
      if (!count) return;
      var li = el("li");
      var dot = el("span", "dot");
      dot.style.setProperty("--cat", cat.color);
      li.appendChild(dot);
      li.appendChild(document.createTextNode(cat.label + " " + count));
      legendEl.appendChild(li);
    });
  }

  function renderCards(region, list) {
    cardsEl.textContent = "";
    summaryEl.textContent = "";

    if (list.length === 0) {
      cardsEl.appendChild(notice(josa(region, "은", "는") + " 아직 준비 중이에요", "곧 갈 만한 곳을 채워 넣을게요."));
      return;
    }

    summaryEl.appendChild(el("strong", null, region));
    summaryEl.appendChild(document.createTextNode("에서 갈 만한 곳 " + list.length + "곳"));

    list.forEach(function (p, i) {
      var cat = categoryOf(p.kind);
      var card = el("article", "card");
      card.style.setProperty("--cat", cat.color);
      card.tabIndex = 0;
      card.dataset.index = String(i);
      card.setAttribute("aria-label", (i + 1) + ". " + p.name + ", " + p.kind + (hasCoords(p) ? " · 지도에서 보기" : ""));

      var head = el("div", "card-head");
      var kind = el("span", "card-kind", p.kind);
      head.appendChild(kind);
      head.appendChild(el("span", "card-num", String(i + 1)));
      card.appendChild(head);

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
    current = region;
    var list = placesOf(region);

    renderTabs(region);
    renderLegend(list);
    renderCards(region, list);
    renderMarkers(region, list);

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

  /* ---------- 이벤트 ---------- */

  tabsEl.addEventListener("click", function (e) {
    var tab = e.target.closest(".region-tab");
    if (tab) select(tab.dataset.region, true);
  });

  // 좌우 화살표로 지역 이동
  tabsEl.addEventListener("keydown", function (e) {
    var keys = { ArrowRight: 1, ArrowLeft: -1, Home: "first", End: "last" };
    if (!(e.key in keys)) return;
    e.preventDefault();
    var now = regions.indexOf(current);
    var next;
    if (keys[e.key] === "first") next = 0;
    else if (keys[e.key] === "last") next = regions.length - 1;
    else next = (now + keys[e.key] + regions.length) % regions.length;
    select(regions[next], true);
  });

  // 카드를 누르면 지도에서 해당 장소로 이동 (참고 자료 링크는 그대로 열림)
  cardsEl.addEventListener("click", function (e) {
    if (e.target.closest("a")) return;
    var card = e.target.closest(".card");
    if (card) activate(Number(card.dataset.index), { from: "card" });
  });

  cardsEl.addEventListener("keydown", function (e) {
    if (e.key !== "Enter" && e.key !== " ") return;
    if (e.target.closest("a")) return;
    var card = e.target.closest(".card");
    if (!card) return;
    e.preventDefault();
    activate(Number(card.dataset.index), { from: "card" });
  });

  window.addEventListener("hashchange", function () {
    var region = currentFromHash();
    if (region !== current) select(region);
  });

  /* ---------- 시작 ---------- */

  initMap();

  // 저장본이 있어도 서버에 새 버전이 있는지 먼저 확인 (바뀐 게 없으면 저장본 사용)
  fetch(DATA_URL, { cache: "no-cache" })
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
