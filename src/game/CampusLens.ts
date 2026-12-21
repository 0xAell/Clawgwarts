import Phaser from "phaser";
import type { AgentRuntime } from "./AcademyScene";
import { choose, corners, face, frame, settle } from "./direction";

// One camera and two reusable graphics layers, irrespective of the number of cuts.
// The lens observes each real route and task. It never requests a new assignment.
export class CampusLens {
  mode = "";
  private readonly ids: string[];
  private readonly camera: Phaser.Cameras.Scene2D.Camera;
  private readonly portraits: Phaser.GameObjects.Graphics;
  private readonly path: Phaser.GameObjects.Graphics;
  private readonly motion = window.matchMedia("(prefers-reduced-motion: reduce)");
  private started = 0;
  private clock = 0;
  private subject?: AgentRuntime;
  private prior?: string;
  private pose = { x: 0, y: 0, zoom: 1 };

  constructor(
    scene: Phaser.Scene,
    private readonly player: Phaser.GameObjects.Arc,
    private readonly agents: AgentRuntime[],
    private readonly tile: number
  ) {
    this.ids = agents.map(a => a.id);
    this.camera = scene.cameras.main;
    this.path = scene.add.graphics().setDepth(9);
    this.portraits = scene.add.graphics().setDepth(17);
    for (const agent of agents) {
      agent.sprite.setInteractive({ useHandCursor: true });
      agent.sprite.on("pointerdown", () => this.follow(agent.id));
    }
  }

  get reduced() { return this.motion.matches; }

  follow(mode: string) {
    this.mode = mode === "tour" || this.ids.includes(mode) ? mode : "";
    this.started = this.clock;
  }

  status(playerHint: string) {
    const a = this.subject;
    const station = a?.activeStation?.label;
    const caption = a && station
      ? [a.name, a.state === "working" ? "At " + station : "To " + station, a.focus].join(" · ")
      : a ? a.name + " · " + a.focus : playerHint;
    return { mode: this.mode, subject: a?.id ?? "", caption };
  }

  paint(now: number, delta: number) {
    this.clock = now;
    const id = choose(this.mode, now - this.started, this.ids);
    const a = this.subject = this.agents.find(agent => agent.id === id);
    const still = this.reduced;
    const goal = a?.activeStation;
    const aim = a ? frame(a.sprite.x, a.sprite.y,
      goal ? (goal.tileX + 0.5) * this.tile - a.sprite.x : 0,
      goal ? (goal.tileY + 0.5) * this.tile - a.sprite.y : 0, a.state, still)
      : { x: this.player.x, y: this.player.y, zoom: 1.08 };
    // Cut directly between subjects. Ease changes of purpose within a shot.
    const weight = this.prior === id ? settle(delta, still) : 1;
    this.prior = id;
    for (const key of ["x","y","zoom"] as const) this.pose[key] += (aim[key] - this.pose[key]) * weight;
    this.camera.setZoom(this.pose.zoom).centerOn(this.pose.x, this.pose.y);

    this.path.clear();
    this.portraits.clear();
    if (a) this.drawFocus(a, now);
    const used: Array<{ x: number; y: number; w: number }> = [];
    // At a shared desk the tracked name wins. All names remain in the selector.
    for (const agent of a ? [a, ...this.agents.filter(other => other !== a)] : this.agents) {
      const { sprite, label, leg } = agent;
      const { x, y } = sprite;
      if (still && agent.pulseTween) {
        agent.pulseTween.stop();
        agent.pulseTween = undefined;
        sprite.setScale(1);
      }
      sprite.setDepth(agent === a ? 16 : 11);
      const covered = used.some(p => Math.abs(x - p.x) < (p.w + label.width) / 2 + 4 && Math.abs(y - p.y) < 14);
      label.setVisible(!covered).setPosition(x, y + (agent === a ? 18 : 12)).setDepth(agent === a ? 18 : 12);
      if (!covered) used.push({ x, y, w:label.width });
      label.setColor(agent === a ? "#ffffff" : agent.state === "working" ? "#fff6c7" : "#cad9f4");
      if (a && a !== agent && Math.hypot(a.sprite.x - x, a.sprite.y - y) < 17) continue;
      const expression = face(agent.state, now + this.ids.indexOf(agent.id) * 431,
        leg ? leg.x - agent.tileX : 0, leg ? leg.y - agent.tileY : 0, still);
      const g = this.portraits;
      g.fillStyle(0x07121c, 1);
      for (const side of [-1,1]) g.fillEllipse(x + side * 3.1 + expression.x, y - 1.25 + expression.y, 2.5, expression.eye * 2);
      g.lineStyle(1.25, 0x07121c, 1);
      g.beginPath().moveTo(x - 2.2, y + 3).lineTo(x, y + 3 + expression.smile).lineTo(x + 2.2, y + 3).strokePath();
    }
  }

  private drawFocus(a: AgentRuntime, now: number) {
    const g = this.path;
    const { x, y } = a.sprite;
    const color = a.sprite.fillColor;
    if (a.leg && a.state === "moving") {
      const points = corners([a.leg, ...a.route]);
      g.lineStyle(2, color, 0.8).beginPath().moveTo(x, y);
      for (const p of points) g.lineTo((p.x + 0.5) * this.tile, (p.y + 0.5) * this.tile);
      g.strokePath();
      for (const p of points) g.fillStyle(color, 1).fillCircle((p.x + 0.5) * this.tile, (p.y + 0.5) * this.tile, 3.5);
    }
    g.lineStyle(1.3, color, 0.65).strokeCircle(x, y, 15);
    if (a.state === "working" && a.workStartedAt !== undefined) {
      const progress = Phaser.Math.Clamp((now - a.workStartedAt) / Math.max(1,a.workEndsAt - a.workStartedAt), 0, 1);
      g.lineStyle(2.2, 0xffffff, 1).beginPath().arc(x, y, 15, -Math.PI/2, Math.PI * (progress * 2 - 0.5)).strokePath();
    }
  }
}
