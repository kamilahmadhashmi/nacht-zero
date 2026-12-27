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
});

engine = new GameEngine(mount, initialSettings, (state) => hud.update(state));

window.addEventListener('beforeunload', () => engine.dispose());
