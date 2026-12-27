import { GameEngine } from './game/GameEngine';
import { loadSettings } from './game/storage';
import { HudController } from './ui/HudController';

const mount = document.getElementById('canvas-mount')!;
const initialSettings = loadSettings();
// Temporarily default to Ashen Depot while Outpost Kalten's button is hidden on the title screen
if (initialSettings.mapId === 'kalten') initialSettings.mapId = 'depot';

let engine: GameEngine;

const hud = new HudController(initialSettings, {
  onDeploy: () => engine.startNewGame(),
  onResume: () => engine.resumeGame(),
  onRestart: () => engine.startNewGame(),
  onReturnToMenu: () => engine.returnToMenu(),
  onMapSelect: (mapId) => engine.previewMap(mapId),
  onSettingsChange: (next) => engine.updateSettings(next),
  onCoopHost: () => engine.hostCoop(),
  onCoopJoin: (code) => engine.joinCoop(code),
  onCoopLeave: () => engine.leaveCoop(),
});

engine = new GameEngine(mount, initialSettings, (state) => hud.update(state));
engine.setCoopStatusListener((status, code, isActive) => hud.setCoopStatus(status, code, isActive));

window.addEventListener('beforeunload', () => engine.dispose());
