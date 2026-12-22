import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";

function loadTsModule(relPath, mocks = {}, extraGlobals = {}) {
  const source = readFileSync(new URL(relPath, import.meta.url), "utf8");
  return evaluateTsSource(source, mocks, extraGlobals);
}

function evaluateTsSource(source, mocks = {}, extraGlobals = {}) {
  const transpiled = ts.transpileModule(source, {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2020,
      strict: true
    }
  }).outputText;

  const module = { exports: {} };
  const localRequire = (specifier) => {
    if (specifier in mocks) {
      return mocks[specifier];
    }
    throw new Error(`Unexpected import in test harness: ${specifier}`);
  };

  const keys = Object.keys(extraGlobals);
  const values = keys.map((k) => extraGlobals[k]);
  const fn = new Function("exports", "require", "module", ...keys, transpiled);
  fn(module.exports, localRequire, module, ...values);
  return module.exports;
}

const hudState = loadTsModule("../src/game/hudState.ts");
const prototypeBusMod = loadTsModule("../src/game/prototypeBus.ts");

const phaserStub = {
  Scene: class Scene {},
  Scenes: {
    Events: {
      SHUTDOWN: "shutdown"
    }
  },
  Math: {
    Clamp(value, min, max) {
      return Math.max(min, Math.min(max, value));
    },
    Linear(p0, p1, t) {
      return (p1 - p0) * t + p0;
    },
    Distance: {
      Between(x1, y1, x2, y2) {
        return Math.hypot(x2 - x1, y2 - y1);
      }
    },
    Vector2: class Vector2 {
      constructor(x = 0, y = 0) {
        this.x = x;
        this.y = y;
      }
    },
    RandomDataGenerator: class RandomDataGenerator {
      between(min) {
        return min;
      }
      frac() {
        return 0.5;
      }
    }
  },
  Input: {
    Keyboard: {
      JustDown() {
        return false;
      }
    }
  }
};

const academySceneMod = loadTsModule("../src/game/AcademyScene.ts", {
  phaser: { __esModule: true, default: phaserStub },
  "./prototypeBus": prototypeBusMod,
  "./hudState": hudState
});
const AcademyScene = academySceneMod.default;

function projectScrollZeroObject(width, height, zoom, x, y, textW = 260, textH = 16) {
  // Mirrors Phaser.Cameras.Scene2D.Camera#preRender + BaseCamera#cull for scrollFactor(0) objects.
  const originX = width * 0.5;
  const originY = height * 0.5;
  const mva = zoom;
  const mvd = zoom;
  const mve = Math.floor(originX + 0.5) - originX * zoom;
  const mvf = Math.floor(originY + 0.5) - originY * zoom;

  const tx = x * mva + mve;
  const ty = y * mvd + mvf;
  const tw = (x + textW) * mva + mve;
  const th = (y + textH) * mvd + mvf;
  const visibleInCull = tw > 0 && tx < width && th > 0 && ty < height;

  return { tx, ty, tw, th, visibleInCull };
}

test("computeOverlayTransform keeps scrollFactor(0) HUD hint inside zoomed Phaser camera bounds", () => {
  // Demonstrate why raw (18, 720 - 26) failed under zoom = 1.08:
  const raw = projectScrollZeroObject(1280, 720, 1.08, 18, 720 - 26);
  assert.ok(raw.tx < 0, "uncompensated x is clipped off the left edge");
  assert.ok(raw.ty > 720, "uncompensated y falls below the 720px viewport");
  assert.equal(raw.visibleInCull, false, "Phaser BaseCamera.cull discards raw coordinates");

  for (const [width, height, zoom] of [
    [1280, 720, 1.08],
    [580, 556, 1.08],
    [1280, 720, 1],
    [1280, 720, 1.45],
    [960, 540, 0.85]
  ]) {
    const layout = hudState.computeOverlayTransform(width, height, zoom);
    const projected = projectScrollZeroObject(width, height, zoom, layout.x, layout.y);
    assert.ok(Math.abs(projected.tx - 18) < 1e-9);
    assert.ok(Math.abs(projected.ty - (height - 26)) < 1e-9);
    assert.ok(Math.abs(layout.scale * zoom - 1) < 1e-9);
    assert.equal(projected.visibleInCull, true);
  }
});

test("AcademyScene.createOverlay updates on resize and detaches ScaleManager listener on shutdown", () => {
  const resizeListeners = new Set();
  const shutdownListeners = [];
  const hint = {
    x: 0,
    y: 0,
    scale: 1,
    scrollFactor: 1,
    depth: 0,
    setScrollFactor(v) {
      this.scrollFactor = v;
      return this;
    },
    setScale(v) {
      this.scale = v;
      return this;
    },
    setDepth(v) {
      this.depth = v;
      return this;
    },
    setPosition(x, y) {
      this.x = x;
      this.y = y;
      return this;
    }
  };

  const sceneDouble = {
    scale: {
      width: 1280,
      height: 720,
      on(event, fn) {
        assert.equal(event, "resize");
        resizeListeners.add(fn);
      },
      off(event, fn) {
        assert.equal(event, "resize");
        resizeListeners.delete(fn);
      }
    },
    cameras: { main: { zoom: 1.08 } },
    add: {
      text(x, y) {
        hint.x = x;
        hint.y = y;
        return hint;
      }
    },
    events: {
      once(event, fn) {
        assert.equal(event, "shutdown");
        shutdownListeners.push(fn);
      }
    }
  };

  AcademyScene.prototype.createOverlay.call(sceneDouble);
  assert.equal(resizeListeners.size, 1);
  assert.equal(shutdownListeners.length, 1);

  const initialProj = projectScrollZeroObject(1280, 720, 1.08, hint.x, hint.y);
  assert.ok(Math.abs(initialProj.tx - 18) < 1e-9);
  assert.ok(Math.abs(initialProj.ty - (720 - 26)) < 1e-9);

  // Resize with updated camera zoom
  sceneDouble.cameras.main.zoom = 1.25;
  for (const listener of resizeListeners) {
    listener({ width: 900, height: 600 });
  }
  const resizedProj = projectScrollZeroObject(900, 600, 1.25, hint.x, hint.y);
  assert.ok(Math.abs(resizedProj.tx - 18) < 1e-9);
  assert.ok(Math.abs(resizedProj.ty - (600 - 26)) < 1e-9);
  assert.ok(Math.abs(hint.scale * 1.25 - 1) < 1e-9);

  // Scene shutdown removes the global ScaleManager resize listener
  shutdownListeners[0]();
  assert.equal(resizeListeners.size, 0);
});

test("settled chain actions report 0s ETA, preserve in-flight actions on trim, and log exact shared awards", () => {
  const logs = [];
  const snapshots = [];
  const stopLog = prototypeBusMod.prototypeBus.onLog((entry) => logs.push(entry));
  const stopSnap = prototypeBusMod.prototypeBus.onSnapshot((snap) => snapshots.push(snap));

  try {
    const scene = Object.create(AcademyScene.prototype);
    Object.assign(scene, {
      rng: {
        between: (min) => min,
        frac: () => 0.1 // always succeeds
      },
      agents: [],
      chainActions: [],
      houseScores: {
        Creators: { points: 20, influence: 1 },
        Builders: { points: 20, influence: 1 },
        Degens: { points: 20, influence: 1 }
      },
      phaseIndex: 0,
      semesterDay: 1,
      phaseEndsAt: 24000,
      chainNonce: 0,
      chainHead: 409812,
      eventCounter: 0,
      connectedPeers: 0,
      onlineUsers: 146
    });

    // Initial snapshot before any simulateStep should compute consistent influence (20 / 21 -> 0.95), not stale 1.00
    scene.publishSnapshot(0);
    assert.deepEqual(
      snapshots.at(-1).houses.map((h) => h.influence),
      [0.95, 0.95, 0.95]
    );

    // Manual point mutation before next simulateStep also stays in sync when snapshot publishes
    scene.houseScores.Creators.points += 6;
    scene.publishSnapshot(16);
    assert.equal(snapshots.at(-1).houses[0].points, 26);
    assert.equal(snapshots.at(-1).houses[0].influence, 1.24);
    scene.houseScores.Creators.points = 20;

    // Enqueue a shared Treasury Altar action (reward = 10 -> floor(10/3) = 3 per house = 9 total awarded)
    scene.enqueueChainAction("You", null, "Treasury Altar: shared catalyst", 10, 0);
    scene.updateChainActions(700); // Queued -> Signing (nextAt = 1350)
    scene.updateChainActions(1400); // Signing -> Broadcast (nextAt = 2250)
    scene.updateChainActions(2300); // Broadcast -> Confirmed

    assert.equal(scene.chainActions[0].status, "Confirmed");
    assert.equal(scene.houseScores.Creators.points, 23);
    assert.equal(scene.houseScores.Builders.points, 23);
    assert.equal(scene.houseScores.Degens.points, 23);
    assert.match(logs.at(-1).message, /\(\+9\)\.$/);

    // Immediately after confirmation, ETA must be 0s (not a phantom 3s countdown)
    scene.publishSnapshot(2300);
    assert.equal(snapshots.at(-1).chain[0].status, "Confirmed");
    assert.equal(snapshots.at(-1).chain[0].etaSeconds, 0);

    // Fill queue with 13 settled entries plus our oldest still-in-flight Broadcast entry at the tail
    scene.chainActions = [
      ...Array.from({ length: 13 }, (_, idx) => ({
        id: `tx-done-${idx}`,
        actor: "Lyra",
        house: "Creators",
        label: "Settled item",
        status: "Confirmed",
        nextAt: 2300,
        expiresAt: 6500,
        reward: 3
      })),
      {
        id: "tx-inflight-oldest",
        actor: "Hex",
        house: "Builders",
        label: "Builder Forge: protocol wiring",
        status: "Broadcast",
        nextAt: 2500,
        expiresAt: 12000,
        reward: 5
      }
    ];

    // Enqueueing a 15th action must evict a settled entry rather than dropping tx-inflight-oldest
    scene.enqueueChainAction("Nova", "Degens", "Signal Pit: risk overlays", 4, 2400);
    assert.equal(scene.chainActions.length, 14);
    assert.ok(
      scene.chainActions.some((a) => a.id === "tx-inflight-oldest"),
      "in-flight Broadcast transaction must not be evicted by settled history"
    );

    const buildersBefore = scene.houseScores.Builders.points;
    const headBefore = scene.chainHead;
    scene.updateChainActions(2500);
    assert.equal(scene.houseScores.Builders.points, buildersBefore + 5);
    assert.equal(scene.chainHead, headBefore + 1);
  } finally {
    stopLog();
    stopSnap();
  }
});

test("HUD escaping and boot error formatting neutralize HTML injection and nullish errors", () => {
  const mainSource = readFileSync(new URL("../src/main.ts", import.meta.url), "utf8");
  // Verify every innerHTML assignment in src/main.ts escapes dynamic string interpolations
  assert.doesNotMatch(mainSource, /\$\{(?:entry|agent|action|house)\.(?:message|timestamp|name|house|state|focus|actor|status|id|label)\}/);

  const elements = new Map();
  function makeElement(tag = "div") {
    return {
      tagName: tag.toUpperCase(),
      className: "",
      innerHTML: "",
      textContent: "",
      children: [],
      get lastElementChild() {
        return this.children.at(-1) ?? null;
      },
      prepend(child) {
        this.children.unshift(child);
      },
      removeChild(child) {
        const idx = this.children.indexOf(child);
        if (idx !== -1) this.children.splice(idx, 1);
      }
    };
  }

  for (const id of [
    "runtime-status",
    "transport-status",
    "phase-chip",
    "semester-day",
    "phase-progress",
    "next-phase",
    "proximity-links",
    "online-users",
    "house-scores",
    "active-agents",
    "chain-queue",
    "event-feed"
  ]) {
    elements.set(id, makeElement());
  }

  const testableMain = mainSource
    .replace('import "./style.css";', "")
    .replace(/async function bootstrap[\s\S]*$/, "");

  const busInstance = loadTsModule("../src/game/prototypeBus.ts");
  evaluateTsSource(
    testableMain,
    {
      "./game/hudState": hudState,
      "./game/prototypeBus": busInstance
    },
    {
      document: {
        getElementById: (id) => elements.get(id) ?? null,
        createElement: (tag) => makeElement(tag)
      }
    }
  );

  const payload = '<img src=x onerror="alert(1)">&\'test\'';
  busInstance.prototypeBus.emitLog({
    id: 1,
    level: "warn",
    timestamp: "12:00:00<script>",
    message: `Boot error: ${payload}`
  });

  const feedItemHtml = elements.get("event-feed").children[0].innerHTML;
  assert.ok(!feedItemHtml.includes("<img"), "raw <img> tag must not appear in feed innerHTML");
  assert.ok(!feedItemHtml.includes("<script>"), "raw <script> tag must not appear in feed innerHTML");
  assert.ok(feedItemHtml.includes("&lt;img src=x onerror=&quot;alert(1)&quot;&gt;&amp;&#39;test&#39;"));

  busInstance.prototypeBus.emitSnapshot({
    generatedAt: 0,
    houses: [{ house: "Creators", points: 20, activeAgents: 1, influence: 0.95 }],
    semester: { day: 1, phase: "Enrollment", progress: 0.2, secondsToNextPhase: 19 },
    agents: [{ name: "Lyra<b>", house: "Creators", state: "Working", focus: "<svg onload=1>", momentum: 55 }],
    chain: [{ id: "tx-1<i>", actor: "You<script>", label: "Altar & <Vault>", status: "Queued", etaSeconds: 1 }],
    proximityLinks: 2,
    onlineUsers: 146
  });

  assert.ok(!elements.get("active-agents").innerHTML.includes("<svg"));
  assert.ok(elements.get("active-agents").innerHTML.includes("Lyra&lt;b&gt;"));
  assert.ok(!elements.get("chain-queue").innerHTML.includes("<script>"));
  assert.ok(elements.get("chain-queue").innerHTML.includes("Altar &amp; &lt;Vault&gt;"));

  assert.equal(hudState.formatErrorMessage(new Error("Failed to load <chunk>")), "Failed to load <chunk>");
  assert.equal(hudState.formatErrorMessage("WebGL context unavailable"), "WebGL context unavailable");
  assert.equal(hudState.formatErrorMessage(null), "null");
  assert.equal(hudState.formatErrorMessage(undefined), "undefined");
  assert.equal(hudState.formatErrorMessage({ message: "Custom error object" }), "Custom error object");
});
