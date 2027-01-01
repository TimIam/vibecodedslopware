// What is known about the damage, who says so, how sure anyone can be, and since when.
// Axes used everywhere: x runs along the bridge, Kerch end negative, Taman end positive.
// y is height above water. z is across: positive = southwest (Black Sea side), negative = northeast
// (Azov side). The rail arch is centred on z = 0, the road bridge on z = -54. Units are metres.
//
// This file is a dated record. A day's picture is everything dated on or before it, so:
//   * a new finding gets `from`, and changed facts go in `rev` under the day they changed;
//   * a new source gets `on`, the day it was added here (before 24 Dec 2026: the day it was published);
//   * nothing already dated in the past is rewritten. `node tools/kerch-check.mjs` fails if it is.
// Daily routine: tools/kerch-daily.md

// Every day the record was checked, oldest first. Days marked rebuilt were put together later from dated sources.
export const DAYS = [
  { d: "2026-11-17", rebuilt: 1 }, { d: "2026-11-19", rebuilt: 1 }, { d: "2026-11-25", rebuilt: 1 }, { d: "2026-12-15", rebuilt: 1 },
  { d: "2026-12-18", rebuilt: 1 }, { d: "2026-12-19", rebuilt: 1 }, { d: "2026-12-20", rebuilt: 1 }, { d: "2026-12-21", rebuilt: 1 },
  { d: "2026-12-22", rebuilt: 1 }, { d: "2026-12-23", rebuilt: 1 },
  { d: "2026-12-24" }, { d: "2026-12-25" }, { d: "2026-12-26" }, { d: "2026-12-27" }, { d: "2026-12-28" },
  { d: "2026-12-29" }, { d: "2026-12-30" }, { d: "2026-12-31" },
  { d: "2027-01-01" },
];

export const CONF = {
  seen: { name: "Visible in imagery", note: "Shows in satellite pictures and is described by more than one source." },
  reported: { name: "Reported by analysts", note: "Described by open-source analysts from pictures. Not independently confirmed." },
  inferred: { name: "Inferred here", note: "Not visible to anyone in public imagery. Drawn so the picture is complete." },
};

const S = {
  ar273: { on: "2026-11-17", t: "Absolutely Reliable Source on the road span falling, 17 Nov", u: "https://t.me/absolutely_reliable/273" },
  ar279: { on: "2026-11-19", t: "Absolutely Reliable Source, 19 Nov image by Dnipro Osint", u: "https://t.me/absolutely_reliable/279" },
  twzNov: { on: "2026-11-19", t: "TWZ with Vantor imagery, 19 Nov", u: "https://www.twz.com/news-features/impacts-of-latest-neptune-missile-strike-on-kerch-bridge-seen-in-satellite-imagery" },
  bi: { on: "2026-11-19", t: "Business Insider with Vantor imagery, 19 Nov", u: "https://www.yahoo.com/news/world/articles/satellite-images-show-damage-ukraine-161546120.html" },
  ar300: { on: "2026-11-25", t: "Absolutely Reliable Source, clear image by Dnipro Osint, 25 Nov", u: "https://t.me/absolutely_reliable/300" },
  krymr: { on: "2026-12-15", t: "Krym.Realii on salvaging the arch, 15 Dec", u: "https://ru.krymr.com/a/krym-kerchenskiy-most-nepod-yemnaya-arka-rossiya-remont/33920465.html" },
  ar337: { on: "2026-12-18", t: "Absolutely Reliable Source, 18 Dec", u: "https://t.me/absolutely_reliable/337" },
  twz18: { on: "2026-12-18", t: "TWZ on the 18 Dec strike", u: "https://www.twz.com/news-features/ukraine-makes-another-run-at-dropping-russias-kerch-bridge-rail-span" },
  ar340: { on: "2026-12-19", t: "Absolutely Reliable Source, 19 Dec images", u: "https://t.me/absolutely_reliable/340" },
  ar347: { on: "2026-12-20", t: "Absolutely Reliable Source, 20 Dec image", u: "https://t.me/absolutely_reliable/347" },
  ar350: { on: "2026-12-20", t: "Absolutely Reliable Source, support before and after", u: "https://t.me/absolutely_reliable/350" },
  marex: { on: "2026-12-20", t: "Maritime Executive, 20 Dec", u: "https://maritime-executive.com/article/this-could-be-curtains-for-the-kerch-bridge" },
  mil: { on: "2026-12-20", t: "Militarnyi on the deformed arch, 20 Dec", u: "https://militarnyi.com/en/news/crimea-kerch-bridge-railway-arch-deformed-after-overnight-attack/" },
  emp: { on: "2026-12-20", t: "Euromaidan Press on the bypass road, 20 Dec", u: "https://euromaidanpress.com/2026/12/20/russia-carves-a-road-out-of-the-kerch-bridges-rail-span-a-month-after-losing-the-road-arch-and-the-bridge-is-attacked-again/" },
  ar351: { on: "2026-12-21", t: "Absolutely Reliable Source, marked-up image, 21 Dec", u: "https://t.me/absolutely_reliable/351" },
  kb1: { on: "2026-12-21", t: "КіберБорошно damage model, 21 Dec", u: "https://t.me/kiber_boroshno/13878" },
  mezha: { on: "2026-12-21", t: "Oboronka: the model's renders, 21 Dec", u: "https://oboronka.mezha.ua/osint-analitiki-vizualizuvali-udar-po-kerchenskomu-mostu-318476/" },
  twzDec: { on: "2026-12-21", t: "TWZ with Vantor imagery, 21 Dec", u: "https://www.twz.com/news-features/ukraine-has-kamikaze-drones-with-warheads-designed-specifically-to-sever-the-kerch-bridge" },
  ap: { on: "2026-12-21", t: "AP via PBS on trains restarting, 21 Dec", u: "https://www.pbs.org/newshour/world/rail-traffic-resumes-on-crimeas-kerch-bridge-a-day-after-ukrainian-attack-russian-official-says" },
  kb2: { on: "2026-12-22", t: "КіберБорошно update on the missing rib heel, 22 Dec", u: "https://t.me/kiber_boroshno/13883" },
  wind: { on: "2026-12-22", t: "Krymsky Veter photo of the repair, 22 Dec", u: "https://t.me/Crimeanwind/114724" },
  oboz: { on: "2026-12-22", t: "OBOZ.UA on the 22 Dec photo", u: "https://war.obozrevatel.com/ukr/section-war/news-tymchasovo-zhyvyy-zyavylosya-svizhe-foto-kerchenskoho-mostu-z-vyrizanoyu-arkoyu-22-12-2026.html" },
  unn: { on: "2026-12-23", t: "UNN on barges at the fallen arch, 23 Dec", u: "https://unn.ua/ru/news/okkupanti-vzyalis-za-raboti-vozle-razrushennoi-arki-krimskogo-mosta-i-prignali-tekhniku" },
  focus: { on: "2026-12-23", t: "Focus.ua on the 23 Dec video", u: "https://focus.ua/voennye-novosti/779276-udar-po-krymskomu-mostu-rf-podognala-barzhi-k-ruinam-arki-video" },
  windTrain: { on: "2026-12-24", t: "Krymsky Veter subscriber on a train crossing the arch, 21 Dec", u: "https://t.me/Crimeanwind/114695" },
  minister: { on: "2026-12-24", t: "Komsomolskaya Pravda on the transport minister's visit, 23 Dec", u: "https://news.mail.ru/society/73578914/" },
  cranes: { on: "2026-12-24", t: "PolitNavigator on the floating cranes a full repair needs, 23 Dec", u: "https://politnavigator.news/peremirie-na-chjornom-more-nuzhno-dlya-vosstanovleniya-mosta-trukhan.html" },
  ar355: { on: "2026-12-25", t: "Absolutely Reliable Source, clear image by Dnipro Osint with cars on the rail bridge, 25 Dec", u: "https://t.me/absolutely_reliable/355" },
  links: { on: "2026-12-25", t: "RIA Novosti: Khusnullin on the two link bridges and the shared rail bridge, 25 Dec", u: "https://ria.ru/20261225/most-2141322765.html" },
  reopen: { on: "2026-12-25", t: "TASS on cars being let back on after a stop for repairs, 25 Dec", u: "https://tass.ru/obschestvo/28454577" },
  windCars: { on: "2026-12-25", t: "Krymsky Veter on cars crossing one direction at a time, 25 Dec", u: "https://t.me/Crimeanwind/114846" },
  rules: { on: "2026-12-25", t: "Novaya Gazeta Europe: which vehicles the transport ministry lets onto the bridge, 25 Dec", u: "https://novayagazeta.eu/articles/2026/12/25/na-krymskom-mostu-zapustili-dvizhenie-avto-po-vremennoi-skheme-news" },
  trains14: { on: "2026-12-25", t: "RIA Novosti Crimea: state of the crossing, with 14 suburban trains, 25 Dec", u: "https://crimea.ria.ru/20261225/krymskiy-most-seychas-chto-proiskhodit-na-obekte-posle-otkrytiya-proezda--1162261379.html" },
  arch25: { on: "2026-12-25", t: "Exilenova+: a driver films the rail arch from inside, with crews at work, 25 Dec", u: "https://t.me/exilenova_plus/36355" },
  noClear: { on: "2026-12-25", t: "Exilenova+ says nobody is clearing the fallen span, 25 Dec", u: "https://t.me/exilenova_plus/36345" },
  aif26: { on: "2026-12-26", t: "AiF Kazan: cars and suburban trains running, long-distance trains stopping at Taman, 26 Dec", u: "https://kazan.aif.ru/society/ocheredey-net-kak-rabotaet-dvizhenie-na-krymskom-mostu-poslednie-novosti" },
  april: { on: "2026-12-26", t: "Vgoru: Ukrainian official says the road span will not be rebuilt before April, 26 Dec", u: "https://vgoru.org/novini/okupanti-imituiut-remont-krimskogo-mostu-ta-narazaiut-vodiyiv-na-nebezpeku-cistikov" },
  kpTrains: { on: "2026-12-26", t: "Kyiv Post on light passenger trains only, at 10 to 20 km/h, 25 Dec", u: "https://www.kyivpost.com/post/93971" },
  putinSeason: { on: "2026-12-26", t: "Lenta.ru: Putin says the bridge may be restored by the tourist season, 10 Dec", u: "https://lenta.ru/news/2026/12/10/putin-prokommentiroval-sroki-vosstanovleniya-krymskogo-mosta/" },
  rgDrive: { on: "2026-12-27", t: "Rossiyskaya Gazeta: a reporter drives across in 30 minutes, with repair crews at work, 26 Dec", u: "https://rg.ru/2026/12/26/reg-ufo/po-krymskomu-mostu-na-mashine-rg-uvidela-kak-rabotaet-pereprava-cherez-proliv.html" },
  rgFirst: { on: "2026-12-27", t: "Rossiyskaya Gazeta on the first day of car traffic, with a hard surface laid on one rail track, 26 Dec", u: "https://rg.ru/2026/12/26/reg-ufo/kak-rabotal-krymskij-most-v-pervyj-den-posle-otkrytiia-dvizheniia-avtomobilej.html" },
  official27: { on: "2026-12-27", t: "The bridge's official traffic channel: no delays on either side at 13:00 Moscow time, 27 Dec", u: "https://t.me/most_official/28897" },
  fleet: { on: "2026-12-27", t: "K-Politika: ship tracking shows 17 support vessels near the fallen span, 9 Dec", u: "https://k-politika.ru/czelaya-flotiliya-vzyalas-za-krymskij-most/" },
  azov: { on: "2026-12-27", t: "Maritime Executive on the blocked channel and Sea of Azov shipping, 9 Dec", u: "https://maritime-executive.com/article/traffic-at-sea-of-azov-ports-has-collapsed-due-to-ukrainian-strikes" },
  fullyWorks: { on: "2026-12-27", t: "News.ru: Khusnullin says the bridge is fully working, on a temporary scheme over the rail bridge, 27 Dec", u: "https://news.ru/regions/husnullin-rasskazal-o-sostoyanii-krymskogo-mosta-posle-udara-vsu" },
  queue27: { on: "2026-12-27", t: "Fontanka on the day's longest queues and a short closure after midnight, 28 Dec Moscow time", u: "https://www.fontanka.ru/2026/12/28/76862276/" },
  speed28: { on: "2026-12-28", t: "UNN: cars take turns on a single lane, limited to 5 km/h, 28 Dec", u: "https://unn.ua/ru/news/dvizhenie-po-odnoi-polose-so-skorostyu-do-5-kmch-v-rf-zayavili-o-polnotsennoi-rabote-krimskogo-mosta" },
  news28: { on: "2026-12-28", t: "News.ru: open to cars with no queues on the morning of 28 Dec", u: "https://news.ru/society/obstanovka-v-krymu-28-dekabrya-chto-s-poezdami-kakie-otmeneny-kak-doehat" },
  buses28: { on: "2026-12-28", t: "RIA Novosti Crimea: passenger buses from Sevastopol now cross the bridge, 28 Dec", u: "https://crimea.ria.ru/20261228/po-krymskomu-mostu-bez-peresadok-kuda-mozhno-uekhat-iz-sevastopolya-1162348808.html" },
  closed28: { on: "2026-12-28", t: "The bridge's official traffic channel: closed to vehicles at 18:17 Moscow time, 28 Dec", u: "https://t.me/most_official/28929" },
  blasts28: { on: "2026-12-28", t: "Krymsky Veter subscribers report two loud explosions in Kerch at 18:10 and 18:12, 28 Dec", u: "https://t.me/Crimeanwind/114995" },
  open28: { on: "2026-12-28", t: "The bridge's official traffic channel: open to vehicles again at 20:37 Moscow time, 28 Dec", u: "https://t.me/most_official/28931" },
  rferl29: { on: "2026-12-29", t: "Radio Free Europe/Radio Liberty: Planet Labs pictures from 25 Dec show how cars are led onto the rail bridge, 29 Dec", u: "https://www.azattyqasia.org/a/russia-crimea-road-bridge-new-photos/33929760.html" },
  official29: { on: "2026-12-29", t: "The bridge's official traffic channel: no delays on either side at 13:00 Moscow time, 29 Dec", u: "https://t.me/most_official/28948" },
  taman29: { on: "2026-12-29", t: "Krym.Realii: long-distance trains will end at Taman until 12 January, 29 Dec", u: "https://t.me/krymrealii/39729" },
  queue29: { on: "2026-12-29", t: "The bridge's official traffic channel: 280 vehicles waiting at 15:00 Moscow time, 29 Dec", u: "https://t.me/most_official/28950" },
  blocked29: { on: "2026-12-29", t: "UNIAN: Ukraine's drone forces commander says the strait is blocked for an indefinite period, 29 Dec", u: "https://www.unian.ua/war/krimskiy-mist-madyar-poobicyav-shcho-skoro-vpade-druga-arka-13606212.html" },
  timetable29: { on: "2026-12-29", t: "Yasnonews: the day's timetable, with 27 suburban trains each way between Taman and Kerch, 29 Dec", u: "https://yasnonews.ru/news/obchestvo/101008_situatsiya_na_krymskom_mostu_29_dekbvbb/" },
  blasts29: { on: "2026-12-29", t: "Krymsky Veter subscribers report gunfire and explosions in the Kerch Strait in the evening, 29 Dec", u: "https://t.me/Crimeanwind/115043" },
  evening29: { on: "2026-12-29", t: "The bridge's official traffic channel: no delays on either side at 22:00 Moscow time, 29 Dec", u: "https://t.me/most_official/28957" },
  closed30: { on: "2026-12-29", t: "The bridge's official traffic channel: closed to vehicles at 01:36 Moscow time, 30 Dec", u: "https://t.me/most_official/28959" },
  open30: { on: "2026-12-29", t: "The bridge's official traffic channel: open to vehicles again at 01:44 Moscow time, 30 Dec", u: "https://t.me/most_official/28960" },
  night30: { on: "2026-12-30", t: "Interesnaya Rossiya on the overnight closure: drone warnings, but no confirmed attack on the bridge or new damage, 30 Dec", u: "https://www.ptoday.ru/17922-krymskij-most-nochju-perekryvali-na-fone-soobschenij-o-bpla-chto-proishodit-na-pereprave-utrom-30-dekabrja.html" },
  official30: { on: "2026-12-30", t: "The bridge's official traffic channel: no delays on either side at 13:00 Moscow time, 30 Dec", u: "https://t.me/most_official/28972" },
  empRebuild: { on: "2026-12-30", t: "Euromaidan Press on estimates for replacing the road arch, 29 Dec", u: "https://euromaidanpress.com/2026/12/29/russia-calls-its-bridge-to-crimea-fully-operational-but-cars-cross-it-on-a-stretch-of-converted-rail-track-and-the-road-arch-is-still-missing/" },
  nikitin30: { on: "2026-12-30", t: "Kommersant: deputy prime minister Nikitin says work on the bridge is in full swing, 30 Dec", u: "https://www.kommersant.ru/doc/9227172" },
  official31: { on: "2026-12-31", t: "The bridge's official traffic channel: no delays on either side at 13:00 Moscow time, 31 Dec", u: "https://t.me/most_official/28997" },
  truce31: { on: "2026-12-31", t: "Interesnaya Rossiya: the New Year ceasefire has begun, with no new strike on the bridge confirmed by morning, 31 Dec", u: "https://www.ptoday.ru/17952-krymskij-most-segodnja-31122026-otkryt-li-proezd-byli-li-novye-ataki-vsu-i-chto-izvestno-o-vosstanovlenii.html" },
  official01: { on: "2027-01-01", t: "The bridge's official traffic channel: no delays on either side at 13:00 Moscow time, 1 Jan", u: "https://t.me/most_official/29021" },
  night01: { on: "2027-01-01", t: "Interesnaya Rossiya: no new strike on the bridge or new damage confirmed after New Year's night, 1 Jan", u: "https://www.ptoday.ru/17976-krymskij-most-segodnja-01012027-byla-li-novaja-ataka-vsu-v-novogodnjuju-noch-chto-izvestno-o-povrezhdenijah.html" },
  timetable01: { on: "2027-01-01", t: "Yasnonews: the day's timetable, with 27 suburban trains each way, and shorter advance ticket sales for spring trains to Crimea, 1 Jan", u: "https://yasnonews.ru/news/obchestvo/101036_situatsiya_na_krymskom_mostu_1_yanv/" },
  drive01: { on: "2027-01-01", t: "Exilenova+: a driver films the damaged end of the rail arch from the road lane, 1 Jan", u: "https://t.me/exilenova_plus/36638" },
  navy01: { on: "2027-01-01", t: "Krymsky Veter: Ukraine's navy spokesperson on limited car traffic, rail capacity and two remaining ferries, 1 Jan", u: "https://t.me/Crimeanwind/115133" },
};

// Pictures. post: a public Telegram post, shown through Telegram's own embed. No post: the publisher's page is linked instead.
// Never copy a picture into this repository; they belong to the people who published them.
const P = {
  nov19: { src: "ar279", post: "absolutely_reliable/279", taken: "19 Nov 2026", cap: "The whole arch section from above, with the road span gone." },
  nov25: { src: "ar300", post: "absolutely_reliable/300", taken: "Published 25 Nov 2026", cap: "The clearest wide view. Kerch is to the right. Wreckage stands in the water beside both road supports." },
  vantorNov: { src: "twzNov", taken: "19 Nov 2026", cap: "Vantor's satellite image of the rail track and the missing road span." },
  vantorBI: { src: "bi", taken: "19 Nov 2026", cap: "Vantor's satellite images of the road gap." },
  taman18: { src: "ar337", post: "absolutely_reliable/337", taken: "18 Dec 2026", cap: "Close view of the Taman arch base. The outline marks the broken ties." },
  kerch19: { src: "ar340", post: "absolutely_reliable/341", taken: "19 Dec 2026", cap: "The whole rail arch. Green marks the earlier hit at the Kerch end, red the 18 December hit at the Taman end." },
  taman19: { src: "ar340", post: "absolutely_reliable/342", taken: "19 Dec 2026", cap: "Close view of the Taman arch base, with the 18 December damage outlined in red." },
  bypassK: { src: "ar340", post: "absolutely_reliable/343", taken: "19 Dec 2026", cap: "Kerch side. Green marks the earlier hit on the track and arch base. Purple marks the slab linking the road to the lifted track." },
  bypassT: { src: "ar340", post: "absolutely_reliable/344", taken: "19 Dec 2026", cap: "Taman side. Purple marks the slab linking road and rail, with construction vehicles queued on the road bridge." },
  wide20: { src: "ar347", post: "absolutely_reliable/347", taken: "20 Dec 2026", cap: "Kerch end through a gap in the cloud, with the fallen road arch's frame in the water." },
  close20: { src: "ar347", post: "absolutely_reliable/348", taken: "20 Dec 2026", cap: "Kerch arch base enlarged. The large outline marks where the ties between the ribs are broken." },
  marked21: { src: "ar351", post: "absolutely_reliable/351", taken: "Published 21 Dec 2026", cap: "The whole rail arch through haze, Kerch to the right. Blue boxes mark the damage. The inset shows the arch before." },
  vantorDec: { src: "twzDec", taken: "Published 21 Dec 2026", cap: "Vantor's satellite images of the arch section after the December strikes." },
  cars25: { src: "ar355", post: "absolutely_reliable/355", taken: "Published 25 Dec 2026", cap: "The clearest view since the December strikes. Kerch is to the right, where the arch steel is dark and tangled. Vehicles are on the rail bridge near both ends of the arch." },
  drive25: { src: "arch25", post: "exilenova_plus/36356", taken: "Published 25 Dec 2026", cap: "From a car inside the rail arch. People in high-visibility clothing stand to the left, beside the vehicle ahead." },
  planet25: { src: "rferl29", taken: "25 Dec 2026", cap: "Planet Labs' satellite image of the whole arch section, further down the article. Kerch is at the top. Both slabs linking road and rail are in place, and wreckage stands in the water beside both road supports." },
  link25: { src: "rferl29", post: "Crimeanwind/115029", taken: "25 Dec 2026", cap: "Planet Labs' satellite image of the Taman side, reposted by Krymsky Veter. Lines of barriers steer vehicles from the road bridge, on the right, across the slab to the rail bridge." },
  arch01: { src: "drive01", post: "exilenova_plus/36639", taken: "Published 1 Jan 2027", cap: "From a car about to enter the rail arch. The steel between the two ribs is blackened, torn and bent, and the inspection walkway on the left is twisted." },
};

// p: where the number sits. cam/look: where the drone parks to inspect it. pics: only for findings that are `seen`.
const LOG = [
  { id: 1, from: "2026-12-22", group: "Rail arch, Kerch end", title: "Heel of the southwest rib is gone", conf: "reported", when: "Reported 22 Dec",
    p: [-105, 43, 9], cam: [-133, 57, 39], look: [-101, 41, 6], views: "LTE",
    text: "The lowest stretch of the main rib, where it meets the support, is missing. A hazy photo of the repair shows a gap there. Krymsky Veter says crews cut the damaged piece out.",
    limit: "No length has been published. The 17 m gap here is scaled from that one photo, so allow several metres either way.", src: "kb2 wind oboz" },
  { id: 2, from: "2026-12-21", group: "Rail arch, Kerch end", title: "Hole about 3 × 4 m in the support crossbeam", conf: "reported", when: "20 Dec",
    p: [-115.5, 31.5, 15.4], cam: [-130, 34, 40], look: [-115, 31, 12], views: "LE",
    text: "A through-hole in the outer end of the crossbeam, the heavy beam that passes the arch's load down to the support columns.",
    limit: "Size and shape are the analysts' estimate. Another channel marks the struck column on the other side, facing the road bridge.", src: "kb1 mezha ar350" },
  { id: 3, from: "2026-12-21", group: "Rail arch, Kerch end", title: "Second hole, about 1.5 × 1.5 m", conf: "reported", when: "20 Dec",
    p: [-120, 32, 11.5], cam: [-145, 37, 29], look: [-117, 31.5, 10], views: "TE",
    text: "A smaller through-hole in the same crossbeam, on the face toward Kerch.",
    limit: "Size and shape are the analysts' estimate.", src: "kb1 mezha" },
  { id: 4, from: "2026-12-20", group: "Rail arch, Kerch end", title: "Support blackened, base peppered by fragments", conf: "reported", when: "20 Dec",
    p: [-112, 14, -8], cam: [-77, 21, -31], look: [-114, 14, -6], views: "RE",
    text: "Before-and-after satellite crops show the support darkened, with black specks across the concrete at its base.",
    limit: "The crop is hazy and low resolution. How deep the damage goes is unknown.", src: "ar350" },
  { id: 5, from: "2026-12-21", group: "Rail arch, Kerch end", title: "Portal bracing torn apart", conf: "seen", when: "20 Dec",
    p: [-98, 50, -4], cam: [-140, 63, -8], look: [-99, 46, 0], views: "RTE",
    text: "The first cross-members tying the two ribs together above the tracks are ripped and bent. They keep the ribs from moving sideways.",
    limit: "The break is clear in several images. The exact shape of the torn steel is approximate.", src: "ar347 ar351 kb1 mezha ar355 drive01", pics: "close20 marked21 cars25 arch01",
    rev: { "2026-12-25": { text: "The first cross-members tying the two ribs together above the tracks are ripped and bent. They keep the ribs from moving sideways. A clear picture published on 25 December shows the steel at this end dark and tangled.", limit: "The exact shape of the torn steel is approximate. Some of the dark shapes in the newest picture could be repair equipment." },
      "2027-01-01": { text: "The first cross-members tying the two ribs together above the tracks are ripped and bent. They keep the ribs from moving sideways. A driver's video published on 1 January shows this from the road lane: blackened, twisted steel between the ribs, and a hole through a cross-member higher up.", limit: "The video's filming date is not given, and it is not evidence of a new strike. The channel does not say which end it shows. The cut road bridge is on the driver's left, which places it at the Kerch end. The exact shape of the torn steel in the model is approximate." } } },
  { id: 6, from: "2026-12-20", group: "Rail arch, Kerch end", title: "Arch deformed at this end", conf: "reported", when: "20 Dec",
    p: [-82, 60, 8], cam: [-118, 78, 58], look: [-84, 50, 0], views: "L",
    text: "Satellite images show the arch end blackened. Analysts and Maritime Executive also call it deformed.",
    limit: "Nobody has published a measured displacement, so the remaining ribs are drawn at their design shape. The zone is flagged, not bent.", src: "ar347 marex mil drive01", pics: "arch01",
    rev: { "2027-01-01": { text: "Satellite images show the arch end blackened. Analysts and Maritime Executive also call it deformed. A driver's video published on 1 January shows soot on both ribs here, and the channel that posted it describes significant deformation of the steel.", limit: "The bent steel that can be made out in the video is between the ribs. Whether the ribs themselves have moved cannot be judged from it, and nobody has published a measurement, so the remaining ribs are drawn at their design shape." } } },
  { id: 7, from: "2026-12-21", group: "Rail arch, Kerch end", title: "Inspection walkway destroyed", conf: "reported", when: "20 Dec",
    p: [-94, 53, -10], cam: [-107, 66, -31], look: [-95, 50, -7], views: "RT",
    text: "Handrails, brackets and decking on the arch's inspection walkway are wrecked.",
    limit: "Shape approximate.", src: "kb1 mezha drive01", pics: "arch01",
    rev: { "2027-01-01": { conf: "seen", text: "Handrails, brackets and decking on the arch's inspection walkway are wrecked. A driver's video published on 1 January shows the walkway beside the left rib twisted and partly hanging loose.", limit: "The video's filming date is not given. Shape approximate." } } },
  { id: 8, from: "2026-11-19", group: "Rail arch, Kerch end", title: "Rails, sleepers and ballast damaged", conf: "seen", when: "Imaged 19 Nov",
    p: [-122, 37.5, 0], cam: [-148, 57, 22], look: [-118, 37, 0], views: "T",
    text: "The track where the arch meets the approach was burned in the November strikes. Vantor's image also shows two or three impact points further along this approach.",
    limit: "Vantor's image shows damage on only one of the two tracks. Track is quick to repair.", src: "kb1 twzNov ar340", pics: "bypassK kerch19 vantorNov",
    rev: { "2026-12-21": { when: "17 Nov to 20 Dec", text: "The track where the arch meets the approach was burned in November and hit again in December. Vantor's November image also shows two or three impact points further along this approach.", limit: "Track is quick to repair, so its condition may already have changed." } } },
  { id: 9, from: "2026-12-21", group: "Rail arch, middle", title: "Cross-member torn between the ribs", conf: "reported", when: "20 Dec",
    p: [17.9, 80, 0], cam: [-6, 97, 24], look: [18, 77, 0], views: "T",
    text: "One of the struts joining the ribs in the central part of the arch is broken through.",
    limit: "Analysts say only 'central part'. This strut was picked because it is next to a marked hit.", src: "kb1 ar351 mezha" },
  { id: 10, from: "2026-12-20", group: "Rail arch, middle", title: "Hit marks on deck and hangers", conf: "reported", when: "20 Dec",
    p: [18.5, 44, -8], cam: [32, 58, -40], look: [15, 44, -4], views: "RT",
    text: "Damage to the deck and to the steel that hangs it from the arch is described near the middle of the span.",
    limit: "Cloud covers much of the image. Positions are approximate and which hangers are hit cannot be made out.", src: "ar351 ar347 mil",
    rev: { "2026-12-21": { text: "Three marked hits between the arch ends: about 95 m from the Taman support, and about 80 m and 42 m from the Kerch support. Damage to the deck and to the steel that hangs it from the arch is described.", limit: "Positions are scaled from the marked-up image, to within about 8 m. Which hangers are hit cannot be made out." } } },
  { id: 11, from: "2026-12-18", group: "Rail arch, Taman end", title: "Arch-base bracing broken", conf: "seen", when: "18 Dec",
    p: [98, 49, 0], cam: [134, 63, 24], look: [97, 46, 0], views: "LTR",
    text: "The ties joining the two ribs at the Taman end are broken inside the area analysts outlined.",
    limit: "Seen through haze. TWZ could not verify the image.", src: "ar351 kb1 ar337 ar340", pics: "taman18 taman19 marked21",
    rev: { "2026-12-21": { when: "18 to 20 Dec", text: "At least one tie between the ribs is broken at this end too. Two hit marks sit on the arch base, one on each rib side.", limit: "Seen through haze. There may be more damage than is drawn." } } },
  { id: 12, from: "2026-12-18", group: "Rail arch, Taman end", title: "More than 100 m of track damaged", conf: "reported", when: "18 Dec",
    p: [128, 37.5, 0], cam: [160, 57, 28], look: [122, 37, 0], views: "LT",
    text: "Reported after the 18 December strike along with damage to the arch. Trains were running again that afternoon, according to Russia's transport ministry.",
    limit: "The exact stretch was not given. Some of it has probably been repaired.", src: "ar337 ar340 twz18" },
  { id: 13, from: "2026-11-17", group: "Road span", title: "Road arch and its deck are in the water", conf: "reported", when: "Fell 17 Nov",
    p: [0, 3, -54], cam: [-22, 76, -148], look: [0, 6, -48], views: "RTE",
    text: "The road arch and the span under it are reported down in the water after two nights of strikes.",
    limit: "No satellite image had been published yet, so the length lost was not known.", src: "bi twzNov krymr ar273 ar279 ar300 ar355 noClear rferl29", pics: "nov25 nov19 vantorNov vantorBI cars25 planet25",
    rev: {
      "2026-11-19": { conf: "seen", text: "The arch and the span under it came down after two nights of strikes. Vantor measured about 225 m of bridge gone. The debris lies across the shipping channel.", limit: "Some reports say 270 m, which is roughly the distance between supports." },
      "2026-12-15": { text: "The arch and the span under it came down after two nights of strikes. Vantor measured about 225 m of bridge gone. The steel weighed more than 5,000 t and lies across the shipping channel." } } },
  { id: 14, from: "2026-11-25", group: "Road span", title: "Kerch-side wreck: arch base and a deck slab", conf: "seen", when: "Imaged 25 Nov",
    p: [-84, 8, -50], cam: [-46, 34, -100], look: [-90, 4, -51], views: "RTE",
    text: "The feet of both ribs and the strut between them stand clear of the water beside the road support, with a slab of roadway inside the frame.",
    limit: "The outline comes from imagery. Heights above water are estimated.", src: "twzDec ar351 ar300 ar347 ar355 rferl29", pics: "nov25 wide20 marked21 vantorDec cars25 planet25",
    rev: { "2026-12-21": { when: "Imaged 20 and 21 Dec", text: "The feet of both ribs and the strut between them stand clear of the water beside the road support. A tilted slab of roadway, lane lines still visible, lies inside the frame." } } },
  { id: 15, from: "2026-11-25", group: "Road span", title: "Taman-side wreck: twisted arch base", conf: "seen", when: "Imaged 25 Nov",
    p: [86, 6, -58], cam: [46, 32, -106], look: [94, 2, -56], views: "RT",
    text: "A twisted frame of arch steel stands in the water beside the road support at the other end.",
    limit: "The outline comes from imagery. Heights above water are estimated.", src: "twzDec ar351 ar300 ar355 rferl29", pics: "nov25 marked21 vantorDec cars25 planet25",
    rev: { "2026-12-21": { when: "Imaged 20 and 21 Dec", text: "A matching frame at the other end. Its outer rib lies almost flat at the waterline." } } },
  { id: 16, from: "2026-11-19", group: "Road span", title: "The rest of the span, underwater", conf: "inferred", when: "No public survey",
    p: [12, -3, -56], cam: [12, 66, -118], look: [8, -4, -56], views: "RT",
    text: "The middle of the arch and roadway cannot be seen from above, so it must have broken up or folded to lie hidden.",
    limit: "How the pieces lie is a guess. Turn off the water to see it.", src: "krymr twzNov",
    rev: { "2026-12-15": { text: "The middle of the arch and roadway cannot be seen from above. The water is 3 to 9 m deep here, depending on the source, so it must have broken up or folded to lie hidden." } } },
  { id: 17, from: "2026-12-22", group: "Repair work", kind: "work", title: "Temporary steel towers at the Kerch end", conf: "reported", when: "Photographed by 22 Dec",
    p: [-93, 27, 16], cam: [-58, 35, 56], look: [-96, 29, 9], views: "LTE",
    text: "Lattice steelwork stands beside the missing rib heel, with more supports built under the span.",
    limit: "Known from one photo and one channel. TWZ could not verify it. Tower position and form are simplified.", src: "wind oboz twzDec unn focus",
    rev: { "2026-12-23": { text: "Lattice steelwork stands beside the missing rib heel, with more supports built under the span. A tug and barges were also seen beside the bridge on 23 December." } } },
  { id: 18, from: "2026-12-19", group: "Repair work", kind: "work", title: "One rail track removed for a bypass road", conf: "seen", when: "Imaged 19 Dec",
    p: [253, 38, -23], cam: [196, 88, -92], look: [240, 36, -22], views: "",
    text: "About 500 m of one track was lifted to make a road lane through the rail arch. Slabs about 140 m beyond each end link it to the road bridge.",
    limit: "Which track was lifted is assumed to be the one nearer the road.", src: "emp ar340 ar355 links reopen windCars arch25 rgDrive rgFirst speed28 buses28 rferl29 drive01", pics: "bypassK bypassT cars25 drive25 planet25 link25 arch01",
    rev: { "2026-12-20": { when: "Imaged 17 to 20 Dec", limit: "Whether any vehicle can use it after 20 December is unknown. Which track was lifted is assumed to be the one nearer the road." },
      "2026-12-25": { title: "Cars use a road lane in place of one rail track", when: "Opened 25 Dec", text: "About 500 m of one track was lifted to make a road lane through the rail arch, and two short link bridges join it to the road bridge. Cars were let onto it on 25 December. A satellite picture shows vehicles on the side nearer the road bridge, at both ends of the arch. A driver's video from inside the arch shows people in high-visibility clothing beside the lane.", limit: "The satellite picture has no date, and the video does not show which part of the arch it was filmed in. That cars cross slowly and one direction at a time comes from eyewitnesses quoted by Krymsky Veter." },
      "2026-12-27": { text: "About 500 m of one track was lifted to make a road lane through the rail arch, and two short link bridges join it to the road bridge. Cars were let onto it on 25 December. People at the checkpoint told the Russian newspaper Rossiyskaya Gazeta that a hard surface was laid on the track bed. A satellite picture shows vehicles on the side nearer the road bridge, at both ends of the arch. A driver's video from inside the arch shows people in high-visibility clothing beside the lane.", limit: "The satellite picture has no date, and the video does not show which part of the arch it was filmed in. That cars take turns in each direction on part of the route comes from eyewitnesses quoted by Krymsky Veter and from a Rossiyskaya Gazeta reporter who drove across." },
      "2026-12-29": { text: "About 500 m of one track was lifted to make a road lane through the rail arch, and two short link bridges, about 35 m long according to Radio Free Europe/Radio Liberty, join it to the road bridge. Cars were let onto it on 25 December. A satellite picture taken that day shows lines of barriers on the road bridge that steer vehicles toward the link. People at the checkpoint told the Russian newspaper Rossiyskaya Gazeta that a hard surface was laid on the track bed. A driver's video from inside the arch shows people in high-visibility clothing beside the lane.", limit: "The driver's video does not show which part of the arch it was filmed in. That cars take turns in each direction on part of the route comes from eyewitnesses quoted by Krymsky Veter and from a Rossiyskaya Gazeta reporter who drove across. That they are let through in groups of 20 comes from one unnamed Feodosia resident." },
      "2027-01-01": { text: "About 500 m of one track was lifted to make a road lane through the rail arch, and two short link bridges, about 35 m long according to Radio Free Europe/Radio Liberty, join it to the road bridge. Cars were let onto it on 25 December. A driver's video published on 1 January shows a dark paved surface between crash barriers, one lane wide, leading into the arch. People in work clothes are beside it, some of them kneeling or sitting at the barriers.", limit: "The video's filming date is not given, and what the people are doing cannot be made out. That cars take turns in each direction on part of the route comes from eyewitnesses quoted by Krymsky Veter and from a Rossiyskaya Gazeta reporter who drove across. That they are let through in groups of 20 comes from one unnamed Feodosia resident." } } },
];

// Each line holds until a later one with the same name replaces it.
const STATUS_LOG = [
  ["2026-11-17", "Road", "Cut since 17 November"],
  ["2026-11-17", "Shipping channel", "Obstructed by the fallen span"],
  ["2026-11-19", "Rail arch", "Standing. Track hit near the Kerch end."],
  ["2026-11-19", "Trains", "Running on one of the two tracks, according to reports"],
  ["2026-12-18", "Rail arch", "Standing, damaged at the Taman end"],
  ["2026-12-18", "Trains", "Halted by the strike, then running again that afternoon according to Russia's transport ministry"],
  ["2026-12-19", "Rail arch", "Standing, with damage visible at both ends"],
  ["2026-12-19", "Trains", "Running, apparently with light loads"],
  ["2026-12-20", "Rail arch", "Standing. Kerch end described as heavily deformed."],
  ["2026-12-20", "Trains", "Suspended after the overnight strike"],
  ["2026-12-21", "Rail arch", "Standing, damaged at both ends and in the middle"],
  ["2026-12-21", "Trains", "Disputed. Crimea's Russian-installed head says suburban trains restarted on 21 December. Ukraine's General Staff calls the line unfit for transport. Long-distance trains stop short."],
  ["2026-12-23", "Shipping channel", "Obstructed by the fallen span. A tug and barges were seen beside the wreck on 23 December. What they are doing is not known."],
  ["2026-12-24", "Trains", "Disputed. Russian officials say suburban trains have run since 21 December. A Krymsky Veter subscriber says one slowed to 3 to 4 km/h at the arch. Ukraine's General Staff called the line unfit for transport. Long-distance trains stop short until repairs are done, with no date given."],
  ["2026-12-24", "Repairs", "Russia's transport minister, who visited the bridge, says crews work around the clock. A retired Russian defence ministry colonel said on state TV that a full repair needs a truce and a special floating crane, and that Russia has only three or four."],
  ["2026-12-25", "Road", "The road arch is still down. Russia opened a temporary lane for cars over the rail arch on the morning of 25 December, closed it at 13:56 Moscow time for repairs, and reopened it more than two hours later. Cars, motorcycles and passenger minibuses are allowed. Trucks, electric cars and hybrids are not."],
  ["2026-12-25", "Trains", "Disputed. Russian state media says 14 suburban trains have been in service between Crimea and the mainland since 24 December. Ukraine's General Staff called the line unfit for transport after the 20 December strike. Long-distance trains still stop short of the bridge."],
  ["2026-12-25", "Repairs", "Crews work on the rail arch while cars pass, according to the channel Exilenova+ and a driver who filmed the crossing. Russian officials give no date for a full repair. A retired Russian defence ministry colonel said on state TV that it needs a truce and a special floating crane, and that Russia has only three or four."],
  ["2026-12-25", "Shipping channel", "Obstructed by the fallen span. Exilenova+ says no work is being done to clear it. A tug and barges were seen beside the wreck on 23 December, and what they were doing is not known."],
  ["2026-12-26", "Road", "The road arch is still down. Cars use the temporary lane over the rail arch, opened on 25 December. The Russian newspaper AiF says it was open at 11:00 Moscow time on 26 December, with no queues at the checkpoints. Cars, motorcycles and passenger minibuses are allowed. Electric cars, hybrids and trucks over 1.5 t unladen are not."],
  ["2026-12-26", "Trains", "Disputed. The Russian newspaper AiF says suburban trains were crossing on 26 December. Kyiv Post says only light passenger trains are let across, at 10 to 20 km/h, and that freight trains are not. Ukraine's General Staff called the line unfit for transport after the 20 December strike. Long-distance trains are kept off the bridge until further notice, and those bound for Crimea from 26 to 29 December stop at Taman, where passengers change to suburban trains or boats."],
  ["2026-12-26", "Repairs", "Crews work on the rail arch while cars pass, according to the channel Exilenova+ and a driver who filmed the crossing. Russian officials give no firm date for a full repair. President Putin said on 10 December, before the latest strikes, that it may well be done by the tourist season. Denys Chystikov, Ukraine's deputy presidential representative in Crimea, said on 26 December that Russia cannot rebuild the road span before April at the earliest, because of the weather in the strait and a lack of equipment under sanctions. A retired Russian defence ministry colonel said on state TV that a full repair needs a truce and a special floating crane."],
  ["2026-12-27", "Road", "The road arch is still down. Cars use the temporary lane over the rail arch, opened on 25 December. Deputy prime minister Marat Khusnullin said on 27 December that the bridge is fully working, though on a temporary scheme. The bridge's official channel reported no delays at 13:00 Moscow time that day, then 275 vehicles waiting at 16:00, 170 of them on the Taman side. Traffic was stopped for about ten minutes just after midnight, with no reason given. A Rossiyskaya Gazeta reporter crossed the strait in 30 minutes, with cars taking turns in each direction on part of the route. Cars, motorcycles and passenger minibuses are allowed. Scheduled buses, electric cars, hybrids and trucks over 1.5 t unladen are not."],
  ["2026-12-27", "Shipping channel", "Obstructed by the fallen span. Maritime Executive said on 9 December that fully laden coastal ships had no practical way through. The Russian site K-Politika said the same day that ship tracking showed 17 support vessels near the wreck, tugs among them. Exilenova+ said on 25 December that no work is being done to clear it. No source shows any of the wreck being lifted."],
  ["2026-12-28", "Road", "The road arch is still down. The temporary lane over the rail arch, opened on 25 December, was closed to vehicles at 18:17 Moscow time on 28 December and reopened at 20:37, with no reason given. The official channel then reported 330 vehicles waiting at 21:00, 250 of them on the Taman side, and no delays by 23:00. Krymsky Veter subscribers reported two loud explosions in Kerch minutes before the closure, and air defence firing toward the strait afterwards. No source checked so far reports new damage to the bridge. Earlier in the day vehicles took turns in each direction, limited to 5 km/h according to the Ukrainian agency UNN, which does not say where that figure comes from. Deputy prime minister Marat Khusnullin called the bridge fully working on 27 December, though on a temporary scheme. Cars, motorcycles and passenger minibuses are allowed, and RIA Novosti Crimea says passenger buses now cross too, on routes from Sevastopol. Electric cars, hybrids and trucks over 1.5 t unladen are not allowed."],
  ["2026-12-29", "Road", "The road arch is still down. Vehicles use the temporary lane over the rail arch, opened on 25 December. The bridge's official channel reported no delays on either side at 13:00 Moscow time on 29 December, then 280 vehicles waiting at 15:00, 180 of them on the Kerch side, and no delays again by 22:00. A Feodosia resident told Radio Free Europe/Radio Liberty that cars are let through in groups of 20. The lane was closed from 18:17 to 20:37 Moscow time on 28 December, with no reason given. Krymsky Veter subscribers reported two loud explosions in Kerch minutes before that closure, and air defence firing toward the strait afterwards. On the evening of 29 December subscribers reported gunfire and explosions in the strait, posted at 20:36. Krymsky Veter then said Russian monitoring channels put it down to exercises. The official channel's hourly posts that evening mention no closure. The lane was then closed for eight minutes overnight, from 01:36 to 01:44 Moscow time on 30 December, with no reason given. No source checked so far reports new damage to the bridge. Deputy prime minister Marat Khusnullin called the bridge fully working on 27 December, though on a temporary scheme. Cars, motorcycles and passenger minibuses are allowed, and RIA Novosti Crimea says passenger buses now cross too, on routes from Sevastopol. Electric cars, hybrids and trucks over 1.5 t unladen are not allowed."],
  ["2026-12-29", "Trains", "Disputed. Russian officials say suburban trains have run since 21 December. The timetable for 29 December, published by the Russian site Yasnonews, lists 27 each way between Taman and Kerch, though it does not show how many ran. Kyiv Post said on 25 December that only light passenger trains are let across, at 10 to 20 km/h, and that freight trains are not. Ukraine's General Staff called the line unfit for transport after the 20 December strike. The carrier Grand Service Express says its long-distance trains to Crimea will end at Taman from 29 December to 12 January, according to Krym.Realii. Passengers go on to Kerch by free suburban train or boat. No date is given for long-distance trains to cross the bridge again."],
  ["2026-12-29", "Repairs", "Crews work on the rail arch while cars pass, according to the channel Exilenova+ and a driver who filmed the crossing. Russian officials give no firm date for a full repair. President Putin said on 10 December, before the latest strikes, that it may well be done by the tourist season. Denys Chystikov, Ukraine's deputy presidential representative in Crimea, said on 26 December that Russia cannot rebuild the road span before April at the earliest, because of the weather in the strait and a lack of equipment under sanctions. An engineer at the British consultancy COWI told Radio Free Europe/Radio Liberty that a new road span would have to be assembled on the Azov coast and brought in by water, because the rail bridge blocks the way from the Black Sea."],
  ["2026-12-29", "Shipping channel", "Obstructed by the fallen span. Robert Brovdi, commander of Ukraine's Unmanned Systems Forces, said on 29 December that passage through the strait is blocked for an indefinite period, first by drones and then by the fallen arch. Maritime Executive said on 9 December that fully laden coastal ships had no practical way through. The Russian site K-Politika said the same day that ship tracking showed 17 support vessels near the wreck, tugs among them. Exilenova+ said on 25 December that no work is being done to clear it. No source shows any of the wreck being lifted."],
  ["2026-12-30", "Road", "The road arch is still down. Vehicles use the temporary lane over the rail arch, opened on 25 December. The lane was closed for eight minutes overnight, from 01:36 to 01:44 Moscow time on 30 December, with no official reason given. The Russian site Interesnaya Rossiya says monitoring channels had warned of drones heading toward the Kerch peninsula less than an hour before. It says there is no confirmed attack on the bridge and no report of new damage. The bridge's official channel then reported no delays on either side in its hourly posts through 13:00. A longer closure, from 18:17 to 20:37 on 28 December, was not explained either. A Feodosia resident told Radio Free Europe/Radio Liberty that cars are let through in groups of 20. Deputy prime minister Marat Khusnullin called the bridge fully working on 27 December, though on a temporary scheme. Cars, motorcycles and passenger minibuses are allowed, and RIA Novosti Crimea says passenger buses now cross too, on routes from Sevastopol. Electric cars, hybrids and trucks over 1.5 t unladen are not allowed."],
  ["2026-12-30", "Repairs", "Crews work on the rail arch while cars pass, according to the channel Exilenova+ and a driver who filmed the crossing. Deputy prime minister Andrei Nikitin said on 30 December that the work is in full swing and that he checks on it himself. Russian officials give no firm date for a full repair. President Putin said on 10 December, before the latest strikes, that it may well be done by the tourist season. Estimates for the road span differ widely. Euromaidan Press reports that the Ukrainian outlet Defense Express expects a new arch to take longer than the original, which took up to two years, while a Russian engineering blog says a simpler truss could be ready within two months. Denys Chystikov, Ukraine's deputy presidential representative in Crimea, said on 26 December that Russia cannot rebuild the span before April at the earliest. An engineer at the British consultancy COWI told Radio Free Europe/Radio Liberty that a new span would have to be assembled on the Azov coast and brought in by water, because the rail bridge blocks the way from the Black Sea."],
  ["2026-12-31", "Road", "The road arch is still down. Vehicles use the temporary lane over the rail arch, opened on 25 December. The bridge's official channel reported no delays on either side in its hourly posts from the afternoon of 30 December to 13:00 Moscow time on 31 December. A New Year ceasefire took effect at 00:01 Moscow time on 31 December and is due to last until 00:01 on 2 January, according to Russia's defence ministry as quoted by the Russian site Interesnaya Rossiya. The site says no new strike on the bridge had been confirmed by that morning. The lane was closed for eight minutes early on 30 December and for over two hours on the evening of 28 December, with no official reason given. A Feodosia resident told Radio Free Europe/Radio Liberty that cars are let through in groups of 20. Deputy prime minister Marat Khusnullin called the bridge fully working on 27 December, though on a temporary scheme. Cars, motorcycles and passenger minibuses are allowed, and RIA Novosti Crimea says passenger buses now cross too, on routes from Sevastopol. Electric cars, hybrids and trucks over 1.5 t unladen are not allowed."],
  ["2027-01-01", "Road", "The road arch is still down. Vehicles use the temporary lane over the rail arch, opened on 25 December. The bridge's official channel reported no delays on either side in every hourly post from 14:00 Moscow time on 31 December to 13:00 on 1 January. The Russian site Interesnaya Rossiya says no new strike on the bridge, and no new damage, had been confirmed after New Year's night. It says unofficial monitoring channels disagree on whether any drones were launched toward Crimea. A New Year ceasefire is due to last until 00:01 Moscow time on 2 January. The lane was closed for eight minutes early on 30 December and for over two hours on the evening of 28 December, with no official reason given. Traffic takes turns in each direction, and a Feodosia resident told Radio Free Europe/Radio Liberty that cars are let through in groups of 20. Deputy prime minister Marat Khusnullin called the bridge fully working on 27 December, though on a temporary scheme. Cars, motorcycles and passenger minibuses are allowed, and RIA Novosti Crimea says passenger buses now cross too, on routes from Sevastopol. Electric cars, hybrids and trucks over 1.5 t unladen are not allowed."],
  ["2027-01-01", "Trains", "Disputed. Russian officials say suburban trains have run since 21 December. The timetable for 1 January, published by the Russian site Yasnonews, lists 27 each way between Taman and Kerch, the same as on 29 December, though it does not show how many ran. Kyiv Post said on 25 December that only light passenger trains are let across, at 10 to 20 km/h, and that freight trains are not. Ukraine's General Staff called the line unfit for transport after the 20 December strike. Long-distance trains to Crimea end at Taman until 12 January, and passengers go on to Kerch by free suburban train or boat. No date is given for long-distance trains to cross the bridge again. Yasnonews says tickets for trains leaving from 28 or 29 March will go on sale 45 days ahead instead of 90, because limits on trains toward Crimea remain. A spokesperson for Ukraine's navy, Dmytro Pletenchuk, said the railway cannot carry its usual volume and that only two ferries are left on the crossing, held up by the weather. Krymsky Veter reported this on 1 January."],
  ["2027-01-01", "Repairs", "People in work clothes stand, kneel or sit beside the road lane at the entrance to the rail arch in a driver's video published on 1 January, while cars pass. The steel between the ribs above them is still torn and blackened. The filming date is not given. Deputy prime minister Andrei Nikitin said on 30 December that the work is in full swing and that he checks on it himself. Russian officials give no firm date for a full repair. President Putin said on 10 December, before the latest strikes, that it may well be done by the tourist season. Estimates for the road span differ widely. Euromaidan Press reports that the Ukrainian outlet Defense Express expects a new arch to take longer than the original, which took up to two years, while a Russian engineering blog says a simpler truss could be ready within two months. Denys Chystikov, Ukraine's deputy presidential representative in Crimea, said on 26 December that Russia cannot rebuild the span before April at the earliest. An engineer at the British consultancy COWI told Radio Free Europe/Radio Liberty that a new span would have to be assembled on the Azov coast and brought in by water, because the rail bridge blocks the way from the Black Sea."],
];

// ---------- the record as it stood on one day ----------
export const LATEST = DAYS[DAYS.length - 1].d;
export let DAY = "", FINDINGS = [], STATUS = [], NEW = { sources: [], findings: [], changed: [] };
export const since = (day) => DAY >= day;                              // for shapes that change on a date
export const has = (id) => FINDINGS.some((f) => f.id === id);          // for shapes that belong to a finding
export const newSources = (day) => { const i = DAYS.findIndex((x) => x.d === day), prev = DAYS[i - 1]?.d || ""; return Object.values(S).filter((s) => s.on <= day && s.on > prev); };
export function setDay(day) {
  DAY = day;
  const i = DAYS.findIndex((x) => x.d === day), prev = DAYS[i - 1]?.d || "", list = (t) => t.split(" ").filter(Boolean);
  FINDINGS = LOG.filter((f) => f.from <= day && !(f.until && f.until <= day)).map(({ rev = {}, from, until, src, pics = "", ...f }) => {
    const o = { ...f, src, pics }; for (const d of Object.keys(rev).sort()) if (d <= day) Object.assign(o, rev[d]);
    o.src = list(o.src).map((k) => S[k]).filter((s) => s.on <= day);
    o.pics = list(o.pics).map((k) => ({ ...P[k], ...{ link: P[k].post ? `https://t.me/${P[k].post}?single` : S[P[k].src].u, from: S[P[k].src].t, on: S[P[k].src].on } })).filter((q) => q.on <= day);
    return o;
  });
  const st = new Map(); for (const [d, k, v] of STATUS_LOG) if (d <= day) st.set(k, v); STATUS = [...st];
  const fresh = (f) => f.from <= day && f.from > prev, moved = (f) => !fresh(f) && Object.keys(f.rev || {}).some((d) => d <= day && d > prev);
  NEW = { sources: newSources(day), findings: LOG.filter(fresh).map((f) => f.id), changed: LOG.filter(moved).map((f) => f.id) };
}
setDay(LATEST);
export const RAW = { S, P, LOG, STATUS_LOG };
