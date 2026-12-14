import { localGet, localSet } from './storage.js';

// Crystal-sharp visually vetted 1080p / 2K / 4K avc1 H.264 anime & atmospheric video catalog
// Syncs OTA updates cleanly from data/catalog.json while retaining a bundled offline fallback.
export const LIVE_CATALOG_VERSION = 4;

const OTA_CATALOG_KEY = 'aether_ota_catalog_v1';
const OTA_ATTEMPT_KEY = 'aether_ota_last_attempt_v1';
const OTA_SYNC_TTL_MS = 12 * 3600 * 1000;
const OTA_ERROR_RETRY_MS = 6 * 3600 * 1000;
const OTA_CDN_URL =
  'https://cdn.jsdelivr.net/gh/Ghost4786/AetherTab-Anime@main/data/catalog.json';
const OTA_RAW_URL =
  'https://raw.githubusercontent.com/Ghost4786/AetherTab-Anime/main/data/catalog.json';

const VALID_CONTENTS = new Set(['scenery', 'male', 'female']);
const REPO_PATTERN = /^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/;
const CATEGORY_PATTERN = /^[a-z0-9_-]{1,24}$/;
const RES_PATTERN = /^\d{3,4}x\d{3,4}$/;

export const BUILTIN_LIVE_CATALOG = Object.freeze([
  // --- Scenery, Landscapes & Atmospheric Anime ---
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/landscape/Sakura tree.mp4', title: 'Luminous Sakura Island', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'arknight/arknights-city-of-tears.1920x1080.mp4', title: 'City of Falling Rain', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/landscape/Summer festival.mp4', title: 'Summer Festival Dusk', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/A different reindeer dao trong le art.mp4', title: 'Snow Wolf Fireside', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/scenery/blue-forest-waterfalls.1920x1080.mp4', title: 'Blue Forest Waterfalls', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/gaming/Spirit blossom festival league of legends.mp4', title: 'Spirit Blossom Shrine', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Hunter x hunter sunny day.mp4', title: 'Sunlit Forest Treehouse', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/My neighbor totoro nap time.mp4', title: 'Totoro Forest Nap', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Totoro 2.mp4', title: 'Totoro Rainy Branch', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Forest dream.mp4', title: 'Golden Firefly Woods', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/scenery/sunset-bridge.1920x1080.mp4', title: 'Sunset Torii Bridge', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/scenery/cat-cloud.1920x1080.mp4', title: 'Summer Sky Cumulus', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/landscape/Fishing in the old chapel.mp4', title: 'Floating Sky Chapel', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/landscape/Windmill.mp4', title: 'Golden Dusk Windmills', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/garden-of-quiet-days.1920x1080.mp4', title: 'Garden of Quiet Days', content: 'scenery', category: 'scenery', res: '1920x1080', tier: 2 },

  // --- Cozy Rooms, Studies & Night Interiors ---
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/art/Cozy room.mp4', title: 'Sunset Studio Loft', content: 'scenery', category: 'cozy', res: '2880x1620', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/art/Her room.mp4', title: 'Midnight Aquarium Study', content: 'scenery', category: 'cozy', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/scenery/coffee-shop.1920x1080.mp4', title: 'Rainy Window Cafe', content: 'scenery', category: 'cozy', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/misc/cozy-bedroom-at-night.1920x1080.mp4', title: 'Cozy Skyline Bedroom', content: 'scenery', category: 'cozy', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/misc/space-bedroom.1920x1080.mp4', title: 'Orbital Loft View', content: 'scenery', category: 'cozy', res: '1920x1080', tier: 2 },
  { repo: 'usman-369/wallpapers', path: 'animated/misc/galaxy-room.1920x1080.mp4', title: 'Galaxy Attic Study', content: 'scenery', category: 'cozy', res: '1920x1080', tier: 2 },

  // --- Cyberpunk, Neon & Cityscapes ---
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Cyberpunk rain firework.mp4', title: 'Cyberpunk Rain Firework', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Neon samuraihigh.mp4', title: 'Neon Megacity Overlook', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/landscape/Night city midnight ads.mp4', title: 'Shinjuku Midnight Neon', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/scenery/cyberpunk-city.1920x1080.mp4', title: 'Cyberpunk Neon Skyline', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Cyberpunk combat cyborg.mp4', title: 'Cyberpunk Eclipse Ronin', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Traveling companions cyberpunk city.mp4', title: 'Neon City Rooftop Trio', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 2 },
  { repo: 'usman-369/wallpapers', path: 'animated/misc/cyberpunk-bedroom.1920x1080.mp4', title: 'Neon Apartment Desk', content: 'scenery', category: 'cyberpunk', res: '1920x1080', tier: 2 },

  // --- Anime JDM & Night Cars ---
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/cars/Jdm neon.mp4', title: 'Rainy Neon JDM Drift', content: 'scenery', category: 'cars', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/cars/anime-jdm.1920x1080.mp4', title: 'Midnight JDM Cruising', content: 'scenery', category: 'cars', res: '1920x1080', tier: 1 },

  // --- Abstract & Cosmos ---
  { repo: 'adiambassador/wallpapers', path: 'abstract/【哲风壁纸】吸积盘-宇宙-星球.mp4', title: 'Cosmic Accretion Disk', content: 'scenery', category: 'abstract', res: '3840x2160', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Abstract human.mp4', title: 'Stardust Silhouette', content: 'scenery', category: 'abstract', res: '1920x1080', tier: 1 },

  // --- Male Anime & Action (crisp >= 2.0 Mbps) ---
  { repo: 'adiambassador/wallpapers', path: 'jjk/gojo-hollow-eyes.1920x1080.mp4', title: 'Gojo Hollow Monochrome', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jujutsu kaisen satoru gojo.mp4', title: 'Gojo Cursed Technique', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'jjk/gojo-blue-eyes-jjk.1920x1080.mp4', title: 'Gojo Six Eyes', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/ jujutsu kaisen sukuna and itadori.mp4', title: 'Sukuna & Yuji Domain', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jujutsu kaisen sukuna 2.mp4', title: 'Sukuna Malevolent Shrine', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/ jujutsu kaisen sukuna.mp4', title: 'Sukuna Crimson Ink', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jujutsu kaisen itadorifushiguronobara.mp4', title: 'JJK First-Year Trio', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Attack on titan no room for emotion.mp4', title: 'Levi & Mikasa ODM Squad', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Attack on titan a titans wrath.mp4', title: 'Titans Wrath Shiganshina', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Attack on titan shingeki no kyojin.mp4', title: 'Colossal Titan Wall Rose', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'usman-369/wallpapers', path: 'animated/characters/itachi-and-kisame-in-the-rain.1920x1080.mp4', title: 'Itachi & Kisame Rain', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Itachi.mp4', title: 'Itachi & Sasuke Storm', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/berserks-merciless-slaughter.1920x1080.mp4', title: 'Guts Dragonslayer Rain', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/ black clover yami sukehiro.mp4', title: 'Yami Sukehiro Crimson', content: 'male', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/wuthering-waves-silent-rain.1920x1080.mp4', title: 'Silent Rain Rover', content: 'male', category: 'gacha', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Hunter x hunter phantom troupe.mp4', title: 'Phantom Troupe Shadow', content: 'male', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jujutsu kaisen kento nanami.mp4', title: 'Kento Nanami Rain', content: 'male', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jojos bizarre adventure.mp4', title: 'Jotaro Stand Menace', content: 'male', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jojos bizarre adventure cosmic meeting.mp4', title: 'Giorno Golden Requiem', content: 'male', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/ black clover yuno.mp4', title: 'Yuno Wind Spirit', content: 'male', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Demon slayer zenitsu agatsuma.mp4', title: 'Zenitsu Thunder Flash', content: 'male', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'jjk/gojo-neon-nights.1920x1080.mp4', title: 'Gojo Neon Nights', content: 'male', category: 'cyberpunk', res: '1920x1080', tier: 2 },

  // --- Female Anime & 4K Game Art ---
  { repo: 'adiambassador/wallpapers', path: 'honkai/【Honkai Star Rail 崩壞：星穹鐵道】Acheron 黃泉 - 02.mp4', title: 'Acheron Twilight Room', content: 'female', category: 'gacha', res: '3840x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'honkai/遐蝶-02.mp4', title: 'Castorice Bamboo Pavilion', content: 'female', category: 'gacha', res: '3840x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/Carlotta.mp4', title: 'Carlotta Crystal Shards', content: 'female', category: 'gacha', res: '3840x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'honkai/崩坏：星穹铁道 - 知更鸟.mp4', title: 'Robin Starlight Halo', content: 'female', category: 'gacha', res: '3840x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/【哲风壁纸】二次元-动态壁纸.mp4', title: 'Shattered Glass Moon', content: 'female', category: 'gacha', res: '4096x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/aoqi-legend.3840x2160.mp4', title: 'Aoqi Crescent Moon', content: 'female', category: 'gacha', res: '3840x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/10200.mp4', title: 'Cantarella Sunlit Atelier', content: 'female', category: 'gacha', res: '3840x2160', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/守岸人雨衣横屏11.mp4', title: 'Shorekeeper Neon Rain', content: 'female', category: 'cyberpunk', res: '2560x1440', tier: 1 },
  { repo: 'Gabriel-Damas/Slide.Anime', path: 'mp4/anime-girl-demon-horns-4k-live-desktop.mp4', title: 'Crimson Oni Maiden', content: 'female', category: 'action', res: '3840x2160', tier: 1 },
  { repo: 'Gabriel-Damas/Slide.Anime', path: 'mp4/nobara-kugisaki-4k-free-live-wallpaper.mp4', title: 'Nobara Crimson Slash', content: 'female', category: 'action', res: '3840x2160', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Inazuma and ikazuchi.mp4', title: 'Sakura Shrine Sisters', content: 'female', category: 'scenery', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/cosmic-princess-kaguya-tsukimi-yachiyo.1920x1080.mp4', title: 'Cosmic Princess Kaguya', content: 'female', category: 'gacha', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Attack on titan mikasa ackerman.mp4', title: 'Mikasa Shiganshina Sky', content: 'female', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Jujutsu kaisen nobara kugisaki.mp4', title: 'Nobara Curse Slash', content: 'female', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Hatsune miku.mp4', title: 'Miku Celestial Crown', content: 'female', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Rezero rem by rui li.mp4', title: 'Rem Lakeside Engawa', content: 'female', category: 'cozy', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/The thorn in the ordinary day.mp4', title: 'Sunset Window Guitarist', content: 'female', category: 'cozy', res: '1920x1080', tier: 1 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Princess ghost blade.mp4', title: 'Princess Feather Throne', content: 'female', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/iunos-twilight-reflection.1920x1080.mp4', title: 'Iuno Twilight Reflection', content: 'female', category: 'gacha', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'honkai/elysia-honkai-impact.1920x1080.mp4', title: 'Elysia Crimson Rose', content: 'female', category: 'gacha', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/denias-reverie.1920x1080.mp4', title: 'Sunlit Glade Sisters', content: 'female', category: 'gacha', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/iuno-beneath-the-silver-moon.1920x1080.mp4', title: 'Iuno Silver Moon', content: 'female', category: 'gacha', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/starfall-elpis-of-the-abyss.1920x1080.mp4', title: 'Starfall of the Abyss', content: 'female', category: 'action', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/hatsune-miku-night.1920x1080.mp4', title: 'Hatsune Miku Starlight', content: 'female', category: 'cyberpunk', res: '1920x1080', tier: 1 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/【哲风壁纸】尖耳朵-白丝-睡姿.mp4', title: 'Indigo Atelier Nap', content: 'female', category: 'cozy', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/chisa-voidlit-touch-of-fate.1920x1080.mp4', title: 'Chisa Eclipse Moon', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/yangyang-xuanling.1920x1080.mp4', title: 'Yangyang Ink Tempest', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'genshin/yumemizuki-mizuki-genshin-impact.1920x1080.mp4', title: 'Yumemizuki Mizuki', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'honkai/evernight-honkai-star-rail.1920x1080.mp4', title: 'Evernight Sunlit Atelier', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'honkai/ye-shunguang-sunset-wind.1920x1080.mp4', title: 'Sunset Wind Sword', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/shorekeeper-breath-of-the-tides.1920x1080.mp4', title: 'Shorekeeper Tides', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/shorekeeper-wuwa.1920x1080.mp4', title: 'Shorekeeper Astral Sea', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/chisa-oceanborn-grace.1920x1080.mp4', title: 'Chisa Oceanborn Grace', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'wuthering_waves/aemeath-wuwa.1920x1080.mp4', title: 'Aemeath Prism Breeze', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'arknight/skadi-arknights-animated.1920x1080.mp4', title: 'Skadi Ocean Tide', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/kurumi.1920x1080.mp4', title: 'Kurumi Clockwork Reverie', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/lamia-punishing-gray-raven.1920x1080.mp4', title: 'Lamia Lotus Ripples', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/selena-garden-elegy.1920x1080.mp4', title: 'Selena Garden Elegy', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'adiambassador/wallpapers', path: 'not_yet_categorized/frieren-the-slayer.1920x1080.mp4', title: 'Frieren Emerald Gaze', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Darling in the franxx zero two sporty.mp4', title: 'Zero Two Horizon Jacket', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Cyberpunk cybergirl.mp4', title: 'Neon Cybergirl Sanctuary', content: 'female', category: 'cyberpunk', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/gaming/Genshin impact ningguang.mp4', title: 'Ningguang Sakura Harbor', content: 'female', category: 'gacha', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/gaming/Nier automata.mp4', title: '2B White Lilies', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/anime/Demon slayer nezuko kamado.mp4', title: 'Nezuko Crimson Flames', content: 'female', category: 'action', res: '1920x1080', tier: 2 },
  { repo: 'LeGitHubDeTai/AnimeBack', path: 'images/animated/Momo in the cityscape.mp4', title: 'Neon Cityscape Walk', content: 'female', category: 'cyberpunk', res: '1920x1080', tier: 2 }
]);

export let LIVE_CATALOG = BUILTIN_LIVE_CATALOG;

let activeCatalogState = {
  catalogVersion: LIVE_CATALOG_VERSION,
  syncedAt: 0,
  source: 'builtin'
};

function sanitizeCatalogItem(raw) {
  if (!raw || typeof raw !== 'object') return null;
  const repo = String(raw.repo || '').trim();
  const path = String(raw.path || '').trim();
  const title = String(raw.title || '').trim();
  const content = String(raw.content || '').trim();
  const category = String(raw.category || 'scenery').trim().toLowerCase();
  const res = String(raw.res || '1920x1080').trim();
  const tier = raw.tier === 1 ? 1 : 2;

  if (!REPO_PATTERN.test(repo)) return null;
  if (
    !path ||
    path.startsWith('/') ||
    path.includes('..') ||
    /^[a-z]+:/i.test(path) ||
    !/\.(mp4|webm)$/i.test(path)
  ) {
    return null;
  }
  if (!title || title.length > 80) return null;
  if (!VALID_CONTENTS.has(content)) return null;
  if (!CATEGORY_PATTERN.test(category)) return null;

  return Object.freeze({
    repo,
    path,
    title,
    content,
    category,
    res: RES_PATTERN.test(res) ? res : '1920x1080',
    tier
  });
}

export function validateCatalogPayload(payload) {
  if (!payload || typeof payload !== 'object') return null;
  const ver = Number(payload.catalogVersion);
  if (!Number.isInteger(ver) || ver < LIVE_CATALOG_VERSION) return null;
  if (!Array.isArray(payload.items) || payload.items.length < 10) return null;

  const clean = [];
  const seen = new Set();
  for (const raw of payload.items) {
    const item = sanitizeCatalogItem(raw);
    if (!item) continue;
    const key = `${item.repo}:${item.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    clean.push(item);
  }
  if (clean.length < 10) return null;
  return { catalogVersion: ver, items: Object.freeze(clean) };
}

export function getActiveCatalogVersion() {
  return activeCatalogState.catalogVersion;
}

export function getLiveCatalogMeta() {
  return {
    catalogVersion: activeCatalogState.catalogVersion,
    count: LIVE_CATALOG.length,
    syncedAt: activeCatalogState.syncedAt,
    source: activeCatalogState.source
  };
}

export async function initLiveCatalog() {
  try {
    const cached = await localGet(OTA_CATALOG_KEY, null);
    if (cached && cached.catalogVersion >= LIVE_CATALOG_VERSION) {
      const validated = validateCatalogPayload(cached);
      if (validated) {
        LIVE_CATALOG = validated.items;
        activeCatalogState = {
          catalogVersion: validated.catalogVersion,
          syncedAt: Number(cached.syncedAt) || 0,
          source: 'ota'
        };
        return getLiveCatalogMeta();
      }
    }
  } catch {
    // Keep built-in fallback on storage failure
  }
  LIVE_CATALOG = BUILTIN_LIVE_CATALOG;
  activeCatalogState = {
    catalogVersion: LIVE_CATALOG_VERSION,
    syncedAt: 0,
    source: 'builtin'
  };
  return getLiveCatalogMeta();
}

export async function syncRemoteCatalog({ force = false } = {}) {
  const prevVersion = activeCatalogState.catalogVersion;
  try {
    const cached = await localGet(OTA_CATALOG_KEY, null);
    if (
      !force &&
      cached &&
      typeof cached.syncedAt === 'number' &&
      Date.now() - cached.syncedAt < OTA_SYNC_TTL_MS
    ) {
      const validated = validateCatalogPayload(cached);
      if (validated) {
        LIVE_CATALOG = validated.items;
        activeCatalogState = {
          catalogVersion: validated.catalogVersion,
          syncedAt: cached.syncedAt,
          source: 'ota'
        };
        return { ...getLiveCatalogMeta(), updated: false, error: '' };
      }
    }
    if (!force) {
      const lastAttempt = await localGet(OTA_ATTEMPT_KEY, 0);
      if (typeof lastAttempt === 'number' && Date.now() - lastAttempt < OTA_ERROR_RETRY_MS) {
        return { ...getLiveCatalogMeta(), updated: false, error: '' };
      }
    }
  } catch {
    // Proceed to network fetch
  }

  const urls = force
    ? [`${OTA_RAW_URL}?t=${Date.now()}`, `${OTA_CDN_URL}?t=${Date.now()}`]
    : [OTA_CDN_URL, OTA_RAW_URL];

  let lastErr = null;
  for (const url of urls) {
    const controller = new AbortController();
    const timer = globalThis.setTimeout(() => controller.abort(), 8000);
    try {
      const resp = await fetch(url, { cache: 'no-store', signal: controller.signal });
      if (!resp.ok) {
        lastErr = new Error(`HTTP ${resp.status}`);
        continue;
      }
      const json = await resp.json();
      const validated = validateCatalogPayload(json);
      if (!validated) {
        lastErr = new Error('Invalid OTA catalog payload');
        continue;
      }

      const syncedAt = Date.now();
      const prevIds = new Set(LIVE_CATALOG.map((item) => getLiveEntryKey(item)));
      const newIds = new Set(validated.items.map((item) => getLiveEntryKey(item)));
      const listChanged =
        validated.catalogVersion > prevVersion ||
        prevIds.size !== newIds.size ||
        [...newIds].some((k) => !prevIds.has(k));

      LIVE_CATALOG = validated.items;
      activeCatalogState = {
        catalogVersion: validated.catalogVersion,
        syncedAt,
        source: 'ota'
      };
      await localSet(OTA_ATTEMPT_KEY, syncedAt);
      await localSet(OTA_CATALOG_KEY, {
        catalogVersion: validated.catalogVersion,
        items: validated.items,
        syncedAt
      });
      return { ...getLiveCatalogMeta(), updated: listChanged, error: '' };
    } catch (err) {
      lastErr = err;
    } finally {
      globalThis.clearTimeout(timer);
    }
  }

  try {
    await localSet(OTA_ATTEMPT_KEY, Date.now());
  } catch {
    // Ignore cooldown write error
  }

  return {
    ...getLiveCatalogMeta(),
    updated: false,
    error: lastErr?.message || 'Offline'
  };
}

function encodeRepoPath(path) {
  return String(path || '')
    .split('/')
    .map((s) => encodeURIComponent(s))
    .join('/');
}

export function getLiveEntryKey(entry) {
  return `${entry.repo}:${entry.path}`;
}

export function buildLiveMediaUrls(entry) {
  const enc = encodeRepoPath(entry.path);
  return [
    `https://cdn.jsdelivr.net/gh/${entry.repo}@main/${enc}`,
    `https://raw.githubusercontent.com/${entry.repo}/main/${enc}`
  ];
}

export function getCatalogSourceUrl(entry) {
  const enc = encodeRepoPath(entry.path);
  return `https://github.com/${entry.repo}/blob/main/${enc}`;
}

function pickLeastRecentlySeen(pool, recentIndexMap, excludeKey) {
  const filtered = pool.filter((item) => getLiveEntryKey(item) !== excludeKey);
  const candidates = filtered.length > 0 ? filtered : pool;

  // Serve curated Tier-1 signature clips first before Tier-2, never repeating until exhausted
  const unseen = candidates.filter((item) => !recentIndexMap.has(getLiveEntryKey(item)));
  if (unseen.length > 0) {
    const unseenTier1 = unseen.filter((item) => item.tier === 1);
    const preferred = unseenTier1.length > 0 ? unseenTier1 : unseen;
    return preferred[Math.floor(Math.random() * preferred.length)];
  }

  const sortedByAge = [...candidates].sort((a, b) => {
    const rankA = recentIndexMap.get(getLiveEntryKey(a)) ?? -1;
    const rankB = recentIndexMap.get(getLiveEntryKey(b)) ?? -1;
    return rankA - rankB;
  });

  const oldestWindow = sortedByAge.slice(0, Math.min(3, sortedByAge.length));
  return oldestWindow[Math.floor(Math.random() * oldestWindow.length)];
}

export function selectNextLiveEntry({
  content = 'mixed',
  category = 'all',
  recentKeys = [],
  lastContent = '',
  excludeKey = ''
} = {}) {
  const recentIndexMap = new Map();
  recentKeys.forEach((key, idx) => recentIndexMap.set(key, idx));

  const byCategory =
    category && category !== 'all'
      ? LIVE_CATALOG.filter((item) => item.category === category)
      : LIVE_CATALOG;
  const themePool = byCategory.length > 0 ? byCategory : LIVE_CATALOG;

  if (content === 'mixed') {
    const buckets = ['scenery', 'male', 'female']
      .map((type) => themePool.filter((item) => item.content === type))
      .filter((arr) => arr.length > 0);

    // Prefer buckets with unseen Tier-1 first, then any unseen, so all styles shine immediately
    const bucketsWithUnseenT1 = buckets.filter((arr) =>
      arr.some((it) => it.tier === 1 && !recentIndexMap.has(getLiveEntryKey(it)) && getLiveEntryKey(it) !== excludeKey)
    );
    const bucketsWithUnseen =
      bucketsWithUnseenT1.length > 0
        ? bucketsWithUnseenT1
        : buckets.filter((arr) =>
            arr.some((it) => !recentIndexMap.has(getLiveEntryKey(it)) && getLiveEntryKey(it) !== excludeKey)
          );
    const activeBuckets = bucketsWithUnseen.length > 0 ? bucketsWithUnseen : buckets;
    const diverseBuckets = activeBuckets.filter((arr) => arr[0].content !== lastContent);
    const bucketChoices = diverseBuckets.length > 0 ? diverseBuckets : activeBuckets;
    const chosenBucket = bucketChoices[Math.floor(Math.random() * bucketChoices.length)] || themePool;
    return pickLeastRecentlySeen(chosenBucket, recentIndexMap, excludeKey);
  }

  const byContent = themePool.filter((item) => item.content === content);
  const fallbackByContent =
    byContent.length > 0 ? byContent : LIVE_CATALOG.filter((item) => item.content === content);
  const pool = fallbackByContent.length > 0 ? fallbackByContent : themePool;
  return pickLeastRecentlySeen(pool, recentIndexMap, excludeKey);
}
