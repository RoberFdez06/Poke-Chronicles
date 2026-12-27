/**
 * Todas las pantallas, de la que se dibuja debajo a la que va encima (Pause va después de la partida para taparla). Las
 * nuevas, al final y en su grupo de boot/scenes*.ts. PadLegend sube sola por encima de todas.
 */
export const SCENE_ORDER: readonly string[] = [
  'Title', 'Menu', 'Slots', 'Starter', 'Game', 'Gacha', 'FirstStarter', 'Mode', 'Settings', 'Pokedex', 'Upgrades', 'Missions', 'Garden', 'RunDex', 'Summary',
  'History', 'Keys', 'BossIntro', 'GymPuzzle', 'FloorIntro', 'FinalPrompt', 'Route', 'SlotSwap', 'Fusion', 'ItemChoice', 'Confirm', 'Controls', 'SecondChance',
  'SeedCode', 'Pause', 'Account', 'PadLegend', 'TowerDefenseMenu', 'TowerDefense', 'Admin', 'SynergyBook', 'Legal', 'TutorTalk', 'TouchEdit',
];

/** Evento del juego (game.events): ha llegado un grupo de pantallas. */
export const SCENES_ADDED = 'scenes-added';
