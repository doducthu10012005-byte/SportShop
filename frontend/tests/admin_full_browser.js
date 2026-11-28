const menu = "#admin-nav";
const account = "[data-account-view=login]";
const customerList = "[data-customers-list]";
const customerDetail = "[data-customer-detail]";
const orderList = "[data-admin-orders-list]";
const orderDetail = "[data-admin-order-detail]";
const catalogRows = "[data-list-output]";
const assets = "[data-assets-output]";
const inventory = "[data-inventory-output]";
const save = "[data-operation-save]";
const close = "[data-operation-close]";
const reloadCustomer = "[data-customer-reload]";
const checks = [];
const faults = [];
const tabs = [];
const control = async (action = "") => (await fetch("/__fixture?action=" + action)).json();
const find = (frame, selector) => frame.contentDocument?.querySelector(selector);
const shown = (frame, selector) => find(frame, selector)?.hidden === false;
const text = (frame, selector) => find(frame, selector)?.textContent.trim() ?? "";
const customerWrites = state => state.customerRequests.filter(item => item.method === "PUT");

function assert(condition, name) {
  if (!condition) throw Error(name);
  checks.push(name);
}

async function wait(condition, name) {
  for (let i = 0; i < 250; i++) {
    if (await condition()) return;
    await new Promise(resolve => setTimeout(resolve, 25));
  }
  throw Error("Timeout " + name);
}

async function open(path, ready) {
  const frame = document.createElement("iframe");
  frame.width = "1440";
  frame.height = "850";
  frame.addEventListener("load", () => {
    frame.contentWindow.addEventListener("error", event => { if (event.error) faults.push(event.error.name); });
    frame.contentWindow.addEventListener("unhandledrejection", () => faults.push("unhandled rejection"));
  });
  frame.src = path;
  document.body.append(frame);
  await wait(ready ? () => shown(frame, ready) : () => !frame.contentWindow.location.href.startsWith("about:") &&
    frame.contentDocument.readyState === "complete", path);
  return frame;
}

async function openTab(path, ready) {
  const tab = window.open(path, "_blank");
  if (!tab) throw Error("Chromium blocked the tab for " + path);
  tabs.push(tab);
  const page = { get contentDocument() { return tab.document; } };
  await wait(() => shown(page, ready), path);
  tab.addEventListener("error", event => { if (event.error) faults.push(event.error.name); });
  tab.addEventListener("unhandledrejection", () => faults.push("unhandled rejection"));
  return page;
}

function click(frame, selector) {
  const element = find(frame, selector);
  if (!element) throw Error("Missing control " + selector);
  element.click();
}

async function follow(frame, selector, ready) {
  const oldPage = frame.contentDocument;
  click(frame, selector);
  await wait(() => oldPage !== frame.contentDocument && shown(frame, ready), selector);
}

function link(frame, label) {
  const anchor = [...frame.contentDocument.querySelectorAll(menu + " a")].find(item => item.textContent.trim() === label);
  if (!anchor) throw Error("Missing sidebar entry " + label);
  return menu + ' a[href="' + anchor.getAttribute("href") + '"]';
}

async function navigate(frame, label, ready) {
  await follow(frame, link(frame, label), ready);
}

function login(frame, name) {
  const form = find(frame, "[data-account-form=login]");
  form.elements.email.value = name + "@example.test";
  form.elements.password.value = "Test-Password123";
  form.requestSubmit();
}

async function logout(frame, selector) {
  click(frame, selector);
  await wait(() => shown(frame, account), "sign out");
}

function searchProduct(frame, keyword) {
  const form = find(frame, "[data-filters]");
  form.elements.keyword.value = keyword;
  form.requestSubmit();
}

function displayState(frame) {
  return find(frame, "[data-list-state]")?.dataset.state;
}

async function screens() {
  const frame = await open("/admin/", account);
  assert((await control()).dashboardRequests.length === 0, "guest redirected before dashboard data can load");
  login(frame, "customer");
  await wait(() => shown(frame, "[data-account-view=profile]"), "Customer session");
  for (const path of ["/admin/", "/admin/catalog/", "/admin/catalog/manage/?view=inventory", "/admin/orders/",
    "/admin/orders/?view=payments", "/admin/customers/"]) {
    const denied = await open(path);
    await wait(() => text(denied, "[data-guard-message]").includes("không có quyền"), "Customer denied at " + path);
    assert(!shown(denied, menu), "Customer blocked at " + path);
    denied.remove();
  }
  const deniedState = await control();
  assert([deniedState.dashboardRequests, deniedState.catalogRequests, deniedState.stockRequests,
    deniedState.adminOrderRequests, deniedState.customerRequests].every(items => items.length === 0),
    "Customer navigation sends no private reads");
  await logout(frame, "[data-account-view=profile] [data-logout]");
  login(frame, "forced");
  await wait(() => shown(frame, "[data-account-view=password]"), "password required");
  const forced = await open("/admin/customers/?id=1");
  await wait(() => shown(forced, "[data-account-view=password]"), "direct protected link requires password change");
  assert((await control()).customerRequests.length === 0 && forced.contentWindow.location.hash === "#password",
    "MustChangePassword blocks Dashboard and links into other modules");
  forced.remove();
  await logout(frame, "[data-account-view=password] [data-logout]");
  login(frame, "admin");
  await wait(() => shown(frame, "[data-recent-output]"), "Dashboard");
  assert(text(frame, "[data-admin-email]") === "admin@example.test", "Admin signs in to Dashboard");

  const refreshBefore = (await control()).calls["auth/refresh"] ?? 0;
  await control("expire");
  await navigate(frame, "Đơn hàng", orderList);
  await navigate(frame, "Thanh toán", orderList);
  assert(frame.contentWindow.location.search === "?view=payments" &&
    (await control()).calls["auth/refresh"] >= refreshBefore + 2, "Dashboard to Orders to Payments restores Admin with refresh");
  await navigate(frame, "Tổng quan", "[data-recent-output]");
  const latest = find(frame, "[data-recent-orders] a");
  const expected = new URL(latest.href);
  await follow(frame, "[data-recent-orders] a", orderDetail);
  assert(frame.contentWindow.location.search === expected.search && shown(frame, "[data-admin-order-history]"),
    "Dashboard recent order opens its matching detail");
  const orderId = expected.searchParams.get("id");
  await follow(frame, 'a[href$="id=' + orderId + '&view=payments"]', orderDetail);
  assert(frame.contentWindow.location.search.includes("view=payments") && shown(frame, "[data-admin-order-payment]"),
    "order detail opens the same payment");
  await follow(frame, 'a[href$="/orders/?id=' + orderId + '"]', orderDetail);
  assert(frame.contentWindow.location.search === expected.search, "payment links back to the same order detail");

  await navigate(frame, "Sản phẩm", catalogRows);
  await control("catalog-hold");
  searchProduct(frame, "QA-BASE");
  assert(displayState(frame) === "loading", "Catalog displays loading while the mock is held");
  await control("catalog-release");
  await wait(() => shown(frame, catalogRows) && !!find(frame, '[data-id="1"]'), "product search");
  await follow(frame, '[data-id="1"] a[href*="productId=1"]', assets);
  assert(text(frame, assets).includes("QA-BASE"), "Catalog product opens the correct variants and images");
  await follow(frame, '[data-variant-id="1"] a[href*="view=inventory"]', inventory);
  assert(new URLSearchParams(frame.contentWindow.location.search).get("keyword") === "QA-BASE" &&
    text(frame, inventory).includes("QA-BASE"), "variant link opens inventory filtered by SKU");
  click(frame, '[data-variant-id="1"] [data-history]');
  await wait(() => shown(frame, "[data-history-output]"), "inventory history");
  assert(text(frame, "[data-history-output]").includes("Hoàn kho"), "inventory shows the linked variant history");
  await navigate(frame, "Sản phẩm", catalogRows);
  searchProduct(frame, "QA-BASE");
  await wait(() => shown(frame, catalogRows) && !!find(frame, '[data-id="1"]'), "return to product");
  await follow(frame, '[data-id="1"] a[href*="productId=1"]', assets);
  click(frame, "[data-upload-image]");
  const canvas = document.createElement("canvas");
  canvas.width = 2;
  canvas.height = 2;
  const blob = await new Promise(resolve => canvas.toBlob(resolve, "image/png"));
  const selected = new DataTransfer();
  selected.items.add(new File([blob], "cross-module.png", { type: "image/png" }));
  const input = find(frame, '[data-operation-form] input[type="file"]');
  input.files = selected.files;
  input.dispatchEvent(new Event("change"));
  await wait(() => !!find(frame, "[data-image-preview]")?.src.startsWith("blob:"), "image preview");
  click(frame, save);
  await wait(() => !!find(frame, '[data-image-id="2"] .product-photo[data-loaded] img'), "mock upload and static image");
  const photo = find(frame, '[data-image-id="2"] img');
  assert(photo.naturalWidth > 0 && photo.ownerDocument.defaultView.getComputedStyle(photo).position === "absolute",
    "uploaded image renders inside the shared product photo frame");
  await navigate(frame, "Thanh toán", orderList);
  assert(frame.contentWindow.location.search === "?view=payments", "payment sidebar works from the catalog assets page");

  await navigate(frame, "Khách hàng", customerList);
  await follow(frame, '[data-customer-id="23"] a', customerDetail);
  assert(text(frame, "[data-customer-status]") === "Đang hoạt động", "customer list opens the matching active profile");
  click(frame, "[data-change-customer-status]");
  await control("customers-hold");
  click(frame, save);
  click(frame, save);
  await wait(async () => customerWrites(await control()).length === 1, "one lock request");
  assert(find(frame, save).disabled, "double-click locks only once");
  await control("customers-release");
  await wait(() => shown(frame, customerDetail) && text(frame, "[data-customer-status]") === "Đã khóa", "lock confirmed by GET");
  await control("customers-mode-lost");
  click(frame, "[data-change-customer-status]");
  click(frame, save);
  await wait(() => shown(frame, customerDetail) && text(frame, "[data-customer-status]") === "Đang hoạt động" &&
    text(frame, "[data-operation-error]").includes("Chưa xác định"), "GET reconciles lost unlock response");
  const unlockedState = await control();
  assert(customerWrites(unlockedState).length === 2 && unlockedState.customerRequests.at(-1).method === "GET" &&
    find(frame, save).disabled, "unlock is reconciled by GET without PUT replay");
  click(frame, close);
  await control("customers-mode-normal");
  await control("customers-mode-server");
  click(frame, reloadCustomer);
  await wait(() => text(frame, "[data-state-title]").includes("Chưa tải"), "customer error");
  assert(!shown(frame, customerDetail) && !text(frame, "[data-state-message]").includes("Nội bộ QA"),
    "error state hides data and internal server text");
  await control("customers-mode-normal");
  await navigate(frame, "Sản phẩm", catalogRows);
  searchProduct(frame, "no-matching-product");
  await wait(() => displayState(frame) === "empty", "empty catalog");
  assert(!shown(frame, catalogRows), "empty state removes the product output");

  return frame;
}

try {
  const frame = await screens();
  const destinations = [
    ["/admin/", "[data-recent-output]"], ["/admin/catalog/", catalogRows],
    ["/admin/catalog/?view=categories", catalogRows], ["/admin/catalog/?view=brands", catalogRows],
    ["/admin/catalog/manage/?view=inventory", inventory], ["/admin/catalog/manage/?productId=1", assets],
    ["/admin/orders/", orderList], ["/admin/orders/?view=payments", orderList], ["/admin/customers/", customerList]
  ];
  const targets = new Set(destinations.map(([url]) => url));
  targets.add("/");
  for (const [path, output] of destinations) {
    const screen = await open(path, output);
    const nav = find(screen, menu);
    const links = [...nav.querySelectorAll("a")].map(anchor => new URL(anchor.href));
    assert(links.length === 9 && links.every(url => url.origin === location.origin && targets.has(url.pathname + url.search)),
      "sidebar routes valid from " + path);
    for (const width of [360, 390, 768, 1440]) {
      screen.width = String(width);
      await wait(() => screen.contentWindow.innerWidth === width, "viewport " + width);
      assert(screen.contentDocument.documentElement.scrollWidth <= width + 1, path + " fits " + width);
      if (width === 360) {
        const sidebar = find(screen, "[data-admin-menu]");
        sidebar.click();
        assert(sidebar.getAttribute("aria-expanded") === "true" && nav.hasAttribute("data-open"), "mobile sidebar opens at " + path);
        nav.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
        assert(sidebar.getAttribute("aria-expanded") === "false" && screen.contentDocument.activeElement === sidebar,
          "Escape closes sidebar and restores focus at " + path);
      }
    }
    screen.remove();
  }
  const catalog = await openTab("/admin/catalog/", catalogRows);
  const customer = await openTab("/admin/customers/?id=23", customerDetail);
  const pay = await openTab("/admin/orders/?view=payments&id=2", orderDetail);
  const customerDoc = customer.contentDocument, paymentDoc = pay.contentDocument;
  click(customer, "[data-change-customer-status]");
  await logout(catalog, "[data-admin-logout]");
  await wait(() => shown(customer, account) && shown(pay, account) && shown(frame, account), "cross-tab logout");
  assert(!customerDoc.querySelector("[data-customers-workspace]").children.length &&
    !paymentDoc.querySelector("[data-orders-workspace]").children.length &&
    !customerDoc.querySelector("[data-operation]").open && localStorage.length === 0,
    "logout in Catalog clears both other modules and closes the pending confirmation");
  login(frame, "admin-other");
  await wait(() => shown(frame, catalogRows), "second Admin");
  await wait(() => [customer, pay].every(page => text(page, "[data-admin-email]") === "admin-other@example.test"),
    "open tabs reflect the account switch");
  assert(text(frame, "[data-admin-email]") === "admin-other@example.test" &&
    !customerDoc.querySelector("[data-customers-workspace]").children.length &&
    !paymentDoc.querySelector("[data-orders-workspace]").children.length, "new Admin signs in without restoring the old pages' data");
  assert(localStorage.length === 1 && localStorage.key(0) === "sportshop.session" && sessionStorage.length === 0,
    "browser stores only its opaque session marker");

  const protectedPage = await open("/admin/customers/?id=23", customerDetail);
  const restrictedDoc = protectedPage.contentDocument;
  await control("admin-full-force");
  click(protectedPage, reloadCustomer);
  await wait(() => shown(protectedPage, "[data-account-view=password]"), "mid-session password gate");
  assert(!restrictedDoc.querySelector("[data-customers-workspace]").children.length &&
    !restrictedDoc.querySelector(menu).hasAttribute("data-open"), "API password requirement clears the old profile and redirects");
  assert(faults.length === 0, faults.join(", ") || "no unexpected JavaScript errors");
  await fetch("/__auth_qa", { method: "POST", body: `PASS ${checks.length}/${checks.length} Admin Full Chromium checks` });
} catch (error) {
  await control("customers-release");
  await control("catalog-release");
  await fetch("/__auth_qa", { method: "POST", body: `FAIL after ${checks.length} checks: ${error.message}` });
} finally {
  for (const tab of tabs) tab.close();
}
