// One consistent, readable icon set (Lucide). Every control uses a familiar
// symbol: phone = voice call, video camera = video call, monitor-up = share.
import {
  MessageCircle, MessagesSquare, Users, UserPlus, UserCheck, UserX, Phone, PhoneOff, PhoneIncoming,
  Camera, Video, VideoOff, Mic, MicOff, Headphones, HeadphoneOff, Settings, Plus, Search, Pin, PinOff,
  ChevronDown, ChevronLeft, ChevronRight, X, Ellipsis, MonitorUp, MonitorX, Maximize, Minimize, Maximize2,
  Minimize2, Volume2, VolumeX, Smile, SmilePlus, Paperclip, SendHorizontal, Check, CheckCheck, ArrowLeft,
  ArrowDown, LogOut, Copy, Reply, Forward, Trash2, Pencil, Bookmark, BookmarkCheck, Bell, BellOff,
  Image, File, FileText, Download, ZoomIn, ZoomOut, RotateCw, PictureInPicture2, LayoutGrid,
  RectangleHorizontal, Monitor, AppWindow, PanelTop, Film, Play, Pause, Gauge, Sparkles, ShieldCheck,
  Moon, Sun, Laptop, AudioLines, Wifi, WifiOff, RefreshCw, SquarePen, Link, Info, CircleUser,
  Palette, Smartphone, Clock3, Hash, Crown, AtSign, Expand, SwitchCamera, ImagePlay, Music,
  CircleAlert, Keyboard, Lock, Circle, Moon as MoonIcon, MinusCircle, EyeOff, CornerUpLeft, Inbox,
  Gamepad2, Brush, Eraser, Undo2, Redo2, CircleDot, Scissors, Star, Move, Contrast, Droplets,
  PenLine, SunDim, PaintBucket, CameraOff, ScanLine, Dices, Trophy, Hand, Scroll, Swords, Disc3,
  Highlighter, Shapes, RectangleHorizontal as Box, Minus, Rainbow, Wand2, FlipHorizontal, Clapperboard, Heart, Rocket, Square, Columns2, Rows2, LayoutDashboard, CircleHelp, Type, House, Bot, Zap, Layers, Slash, ArrowUpRight, User, Hourglass, createElement
} from 'lucide';

const map = {
  chat: MessageCircle, chats: MessagesSquare, users: Users, addUser: UserPlus, userCheck: UserCheck,
  userX: UserX, phone: Phone, hangup: PhoneOff, incoming: PhoneIncoming, video: Video, videoOff: VideoOff, camera: Camera,
  mic: Mic, micOff: MicOff, headphones: Headphones, deafen: HeadphoneOff, settings: Settings, plus: Plus,
  search: Search, pin: Pin, unpin: PinOff, down: ChevronDown, back: ChevronLeft, next: ChevronRight,
  close: X, more: Ellipsis, share: MonitorUp, stopShare: MonitorX, fullscreen: Maximize,
  exitFullscreen: Minimize, expand: Maximize2, collapse: Minimize2, volume: Volume2, muted: VolumeX,
  emoji: Smile, react: SmilePlus, attach: Paperclip, send: SendHorizontal, check: Check, read: CheckCheck,
  arrowLeft: ArrowLeft, arrowDown: ArrowDown, logout: LogOut, copy: Copy, reply: Reply, forward: Forward,
  trash: Trash2, edit: Pencil, bookmark: Bookmark, bookmarked: BookmarkCheck, bell: Bell, bellOff: BellOff,
  image: Image, file: File, doc: FileText, download: Download, zoomIn: ZoomIn, zoomOut: ZoomOut,
  rotate: RotateCw, pip: PictureInPicture2, grid: LayoutGrid, speaker: RectangleHorizontal,
  monitor: Monitor, window: AppWindow, tab: PanelTop, film: Film, play: Play, pause: Pause, gauge: Gauge,
  sparkles: Sparkles, shield: ShieldCheck, moon: Moon, sun: Sun, system: Laptop, audio: AudioLines,
  wifi: Wifi, offline: WifiOff, refresh: RefreshCw, compose: SquarePen, link: Link, info: Info,
  profile: CircleUser, palette: Palette, phoneDevice: Smartphone, clock: Clock3, hash: Hash, crown: Crown,
  at: AtSign, expandAll: Expand, flipCamera: SwitchCamera, gif: ImagePlay, music: Music, alert: CircleAlert,
  keyboard: Keyboard, lock: Lock, dot: Circle, idle: MoonIcon, dnd: MinusCircle, invisible: EyeOff,
  jump: CornerUpLeft, inbox: Inbox, games: Gamepad2, brush: Brush, eraser: Eraser,
  undo: Undo2, redo: Redo2, record: CircleDot, clip: Scissors, star: Star, move: Move,
  contrast: Contrast, drops: Droplets, pen: PenLine, glow: SunDim, fill: PaintBucket,
  noCamera: CameraOff, frame: ScanLine, dice: Dices, trophy: Trophy, hand: Hand, paper: Scroll,
  duel: Swords, disc: Disc3, marker: Highlighter, shapes: Shapes, box: Box, line: Minus,
  rainbow: Rainbow, wand: Wand2, mirror: FlipHorizontal, movie: Clapperboard, heart: Heart,
  activity: Rocket, stop: Square, columns: Columns2, rows: Rows2, layout: LayoutDashboard, question: CircleHelp, text: Type,
  home: House, bot: Bot, zap: Zap, layers: Layers, slash: Slash, arrowDraw: ArrowUpRight, user: User, timer: Hourglass
};

const cache = new Map();
export function icon(name, size = 20, stroke = 2) {
  const key = name + ':' + size + ':' + stroke;
  if (cache.has(key)) return cache.get(key);
  const node = map[name] || map.info;
  const svg = createElement(node);
  svg.setAttribute('width', size);
  svg.setAttribute('height', size);
  svg.setAttribute('stroke-width', stroke);
  svg.setAttribute('aria-hidden', 'true');
  svg.removeAttribute('class');
  svg.classList.add('i');
  const html = svg.outerHTML;
  cache.set(key, html);
  return html;
}
