import * as THREE from 'three';
import { Scene } from '../scene.js';
import { buildStreet } from '../env.js';
import { hdReady } from '../hdassets.js';
import { hdStreet } from '../hdstreet.js';
import { hdBrougham } from '../hdcars.js';
import { makeBrougham, Rig, SPECS } from '../models.js';
import { newStats } from '../stats.js';
import { readSave, SAVE_SCENES } from '../save.js';
import { EPISODES, SELECTABLE } from '../episodes.js';

export class TitleScene extends Scene {
  enter() {
    const g = this.game;
    const hd = hdReady() && g.gfx.hd, street = { time: 'sunset' };
    if (hd) { this.look = { film: 1.0, bloom: 0.34, bloomFrom: 0.9, bloomRadius: 0.65, blur: 0 }; hdStreet(this, street); } else buildStreet(this.scene, street);
    this.car = hd ? hdBrougham() : makeBrougham();
    this.car.root.position.set(-2.6, 0, 20);
    this.car.root.rotation.y = 0.15;
    this.scene.add(this.car.root);
    if (hd) this.car.beam.intensity = 14;   // it isn't dark yet
    this.hammer = new Rig(SPECS.hammer);
    this.hammer.root.position.set(-0.8, 0, 21.6);
    this.hammer.root.rotation.y = -0.4;
    this.delgado = new Rig(SPECS.delgado);
    this.delgado.root.position.set(-0.6, 0, 19.2);
    this.delgado.root.rotation.y = -0.9;
    this.scene.add(this.hammer.root, this.delgado.root);
    this.camera.fov = 50;

    g.ui.L.scene.innerHTML = `
      <div class="title-wrap">
        <div class="logo"><span class="l1">HAMMER</span><span class="l2">&amp;</span><span class="l3">DELGADO</span></div>
        <div class="tagline">SEASON 1 · NOW WITH 2 EPISODES</div>
      </div>
      <div class="press">${matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window ? 'TAP TO START' : 'PRESS START'}</div>
      <div class="legal">An affectionate parody of 1980s TV cop shows. All characters are fictional. No fruit carts were harmed. (Several were.)</div>`;
    g.ui.fade(0, 1.2);
    this.stage = 'press';
    if (g.audio.ctx) { g.audio.playSong('theme'); this.toMenu(); }
  }

  toMenu() {
    if (this.stage === 'menu') return;
    this.stage = 'menu';
    const press = this.game.ui.L.scene.querySelector('.press');
    if (press) press.remove();
    this.run(() => this.mainMenu());
  }

  async mainMenu() {
    const g = this.game;
    for (;;) {
      const save = readSave();
      const c = await this.w(g.ui.menu(
        [
          ...(save ? [{ label: `CONTINUE · ${SAVE_SCENES[save.scene]}`, value: 'continue' }] : []),
          { label: 'NEW GAME', value: 'new' },
          { label: 'SCENE SELECT', value: 'select' },
          { label: 'CONTROLS', value: 'controls' },
          { label: g.gfxLabel, value: 'gfx' },
        ],
        { cls: 'low', foot: 'ARROWS / STICK + ENTER / A · MOUSE WORKS TOO' },
      ));
      if (c === 'controls') { await this.w(g.showControls()); continue; }
      if (c === 'gfx') { g.toggleGraphics(); continue; }
      if (c === 'continue') {
        g.mode = save.mode === 2 ? 2 : 1;
        g.stats = { ...newStats(save.stats?.ep || 1), ...save.stats };
        await this.w(g.ui.fade(1, 0.6));
        return g.goto(save.scene);
      }
      if (c === 'new') {
        for (;;) {
          const ep = await this.episode('NEW GAME');
          if (!ep) break;
          const pl = await this.players(save ? `Starting over replaces your saved spot: <b>${SAVE_SCENES[save.scene]}</b>.` : '');
          if (pl) return this.start(pl, ep.scenes[0], ep.n);
        }
        continue;
      }
      if (c === 'select') {
        for (;;) {
          const ep = await this.episode('SCENE SELECT');
          if (!ep) break;
          let picked = false;
          for (;;) {
            const sc = await this.w(g.ui.menu(
              [...SELECTABLE[ep.n].map(([value, label]) => ({ label, value })), { label: '◂ BACK', value: null }],
              { cls: 'low', title: `EPISODE ${ep.n}`, back: null },
            ));
            if (!sc) break;
            const pl = await this.players('');
            if (pl) { picked = true; await this.start(pl, sc, ep.n); break; }
          }
          if (picked) return;
        }
      }
    }
  }

  /** Pick an episode, or null for BACK. */
  episode(title) {
    return this.w(this.game.ui.menu(
      [...EPISODES.map((e) => ({ label: `EP ${e.n} · ${e.title}`, value: e })), { label: '◂ BACK', value: null }],
      { cls: 'low', title, back: null },
    ));
  }

  /** 1 or 2 players, or null for BACK. */
  players(text) {
    return this.w(this.game.ui.menu(
      [{ label: '1 PLAYER', value: 1 }, { label: '2 PLAYERS · CO-OP', value: 2 }, { label: '◂ BACK', value: null }],
      { cls: 'low', title: "WHO'S ON THE CASE?", text, back: null },
    ));
  }

  async start(players, scene, ep = 1) {
    const g = this.game;
    g.mode = players;
    g.stats = newStats(ep);
    await this.w(g.ui.fade(1, 0.6));
    g.goto(scene);
  }

  update(dt) {
    const g = this.game;
    if (this.stage === 'press') {
      const inp = g.input;
      if (inp.pressed.size || inp.tapped || inp.pads.some((p) => p.buttons.some((b, i) => inp.btnPressed(p, i)))) {
        g.audio.init();
        g.audio.playSong('theme');
        g.audio.sfx('confirm');
        this.toMenu();
      }
    }
    const a = this.t * 0.12;
    const c = new THREE.Vector3(-1.6, 1.3, 20.4);
    this.camera.position.set(c.x + Math.sin(a) * 9, 2.2 + Math.sin(this.t * 0.3) * 0.3, c.z + Math.cos(a) * 9);
    this.camera.lookAt(c.x, 2.4, c.z);
    this.hammer.update(dt, { pose: 'cross' });
    this.delgado.update(dt, { pose: 'hips' });
  }
}
