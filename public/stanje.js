/* Roksal · stanje funkcij (v3.39)
   En seznam za javno stran in za pomoč v aplikaciji — brez dveh resnic.
   Oznake: danes = na voljo zdaj · delno = deluje z omejitvijo · razvoj = v razvoju · ni = ni v načrtu.  */
(function () {
  const STANJE = [
    { key: 'danes', label: 'Na voljo zdaj', cls: 'b-green' },
    { key: 'delno', label: 'Delno na voljo', cls: 'b-amber' },
    { key: 'razvoj', label: 'V razvoju', cls: 'b-blue' },
    { key: 'ni', label: 'Ni v načrtu', cls: 'b-gray' },
  ];
  const FEATURES = [
    { name: 'Delavniška risba A4 iz mer — pogled, prerez, mere, pritrdila', st: 'danes',
      note: 'Nastane iz vnesenih mer ali iz izmere na terenu; revizija R1 → R2.', group: 'Delavnica' },
    { name: 'Razrezna lista po palicah z rezom 3,2 mm in kodami kosov', st: 'danes',
      note: 'Vsak kos ima kodo K-01, K-02 … — ista koda je na risbi, listi in etiketi.', group: 'Delavnica' },
    { name: 'Etikete kosov za tisk (A4, 3 × 7) s QR kodo', st: 'danes',
      note: 'Ena etiketa na dolžino profila: koda, dolžina, ×količina, QR s seznamom kosov.', group: 'Delavnica' },
    { name: 'Izkoristek, uporabni ostanki in odpadek — kot številka', st: 'danes',
      note: 'Ostanki ≥ 400 mm gredo nazaj na polico in se porabijo pred novo palico.', group: 'Material' },
    { name: 'Register odrezkov: »najprej polica, potem palica«', st: 'danes',
      note: 'Demo terasa 34 m²: 82 → 68 palic (14 odrezkov, 28 m); ograja 18 m: 48 → 44 palic (12 odrezkov, 13,6 m).', group: 'Material' },
    { name: 'Cene v enotah €/m², €/kos in €/paket + prenos iz zadnje ponudbe', st: 'danes',
      note: 'Pretvorba prek širine profila; pakiranje je označeno kot predpostavka (†).', group: 'Cene' },
    { name: 'Števec »ocenjeno 6 od 8 postavk«', st: 'danes',
      note: 'Pove, koliko postavk ima ceno — brez tihega podcenjevanja ocene.', group: 'Cene' },
    { name: 'Formule v merah (=L/15, =(L-40)/3)', st: 'danes',
      note: 'Razmik, višina in širine se izračunajo iz dolžine; brez eval(), neveljavna formula je označena.', group: 'Delavnica' },
    { name: 'Spoj kosov, daljših od palice — poravnan s stebrom', st: 'danes',
      note: '18 000 mm letve na palici 4 000 mm → 5 delov s spoji na 3 600 / 7 200 / 10 800 / 14 400 mm; oznaka S1 … S4 na risbi.', group: 'Delavnica' },
    { name: 'Skupni rezi glava–rep pri 45° zaključkih', st: 'danes',
      note: 'Na vsakem vogalu lomljene ograje pokaže, koliko rezov in odpada prihrani en sam rez za dva kosa — z detajlom na risbi.', group: 'Delavnica' },
    { name: 'Excel z živimi formulami (razrez + povzetek)', st: 'danes',
      note: 'Datoteka nastane v brskalniku, tudi brez povezave: vsote so formule, Excel jih ob odprtju preračuna.', group: 'Pisarna' },
    { name: 'Ponudba s potrditvijo prek povezave in naročilo dobavitelju', st: 'danes',
      note: 'Stranka potrdi v brskalniku; naročilo gre iz iste razrezne liste.', group: 'Pisarna' },
    { name: 'Račun iz sprejete ponudbe — postavke, DDV po stopnji, popust, avans 30 %', st: 'danes',
      note: 'Postavke se prepišejo iz ponudbe, plačan avans se odšteje na končnem računu, izvoz za računovodstvo bere DDV iz postavk.', group: 'Pisarna' },
    { name: 'Opomniki za račune po lestvici (3 dni pred rokom, 3 in 14 dni po roku)', st: 'danes',
      note: 'Vsaka stopnja se pošlje enkrat; plačilo računa ustavi vse nadaljnje opomnike. Aplikacija obresti ne obračuna sama — opozori in besedilo pripravi.', group: 'Pisarna' },
    { name: 'Razdelki v ponudbi (Material, Izvedba …)', st: 'danes',
      note: 'Razdelek samo razdeli postavke: ne šteje v skupni znesek, ne pride na račun, na potrditveni strani in v PDF pa je naslov skupine postavk.', group: 'Ponudbe' },
    { name: 'Fotografija računa pri drugih stroških naročila', st: 'delno',
      note: 'Fotografija se shrani kot dokazilo ob strošku (do ~500 kB) in se odpre iz marže; zneska aplikacija iz slike ne prebere sama — brez OCR.', group: 'Pisarna' },
    { name: 'Potrditev ponudbe s kodo, poslano po e-pošti', st: 'danes',
      note: 'Šestmestna koda velja 10 minut, uporabi se enkrat, po 5 napačnih poskusih je potrditev blokirana. Brez nastavljene pošte se koda v demu pokaže na strani.', group: 'Ponudbe' },
    { name: 'UPN QR na računu in opominu (ZBS standard)', st: 'delno',
      note: 'Koda ima 20 polj s kontrolno vsoto in je zapisana v ISO-8859-2 (č/š/ž se ne izgubijo); preizkusiti jo je treba s pravimi mobilnimi bankami — oznake ECI 4 v kodi še ni, zato za zdaj »delno«.', group: 'Pisarna' },
    { name: 'Kontrolni seznam »Pripravljeno za izdelavo« pred razrezom', st: 'danes',
      note: 'Sedem točk (mere, pravila programa, kosi s kodami, naročilo, izmera, vsota odsekov, izdana revizija). Izvoz razrezne liste je zaklenjen, dokler seznam ni potrjen; izjema velja le z razlogom in se zapiše v dejavnost. Nova revizija potrditev razveljavi.', group: 'Delavnica' },
    { name: 'Meritveni list za ograjo — debeline slojev, okapnica, padec, vagres', st: 'danes',
      note: 'List ima tudi način pritrditve (od zgoraj / na čelo plošče / stenska konzola), fotografije vezane na mero in kontrolo »vsota odsekov = skupna dolžina«.', group: 'Teren' },
    { name: 'Izkaz stranke in plačilna disciplina', st: 'danes',
      note: 'Odprto, zapadlo, povprečni dnevi do plačila in delež pravočasnih plačil; natisne se A4 ali izvozi v CSV. Stanje plačil preverite na bančnem izpisku.', group: 'Pisarna' },
    { name: 'Prošnja za oceno po plačilu', st: 'delno',
      note: 'Sporočilo s povezavo do ocen se pošlje šele po plačilu; povezavo vnesete ročno ali z nastavitvijo GOOGLE_REVIEW_URL. Ocene se v aplikaciji ne zbirajo.', group: 'Pisarna' },
    { name: 'E-račun (e-SLOG 2.0 / EN 16931 XML)', st: 'razvoj',
      note: 'Zakon ZIERDED zahteva strukturiran e-račun med podjetji od 1. 1. 2028 — pripravljamo izvoz s predhodnim pregledom podatkov; Peppol omrežje ni v načrtu.', group: 'V razvoju' },
    { name: 'Izmera na terenu, shrani in nadaljuj s kodo', st: 'danes',
      note: 'Koda XXX-XXX prenese delo med telefonom in pisarno.', group: 'Teren' },
    { name: 'Delo brez signala — terenski paket', st: 'danes',
      note: 'Vse za eno montažo v eni datoteki, brez povezave.', group: 'Teren' },
    { name: '2D razpored plošč (nesting) iz DXF', st: 'razvoj',
      note: 'Za zdaj le 1D razrez palic; plošče so v načrtu, ne še v izdelavi.', group: 'V razvoju' },
    { name: 'Parametrične ograje (višina, naklon, razmik iz ene številke)', st: 'razvoj',
      note: 'Standardna pravila so vgrajena; polna parametrizacija je v razvoju.', group: 'V razvoju' },
    { name: 'Mere s kamere (fotogrametrija)', st: 'ni',
      note: 'Meritev ostane ročna — app pomaga pri zapisu in kontrolni meri, ne meri namesto vas.', group: 'Ni v načrtu' },
    { name: 'Statični izračun nosilnosti obstoječe konstrukcije', st: 'ni',
      note: 'Aplikacija preverja pravila programa; statiko potrdi odgovorni projektant.', group: 'Ni v načrtu' },
  ];

  window.ROKSAL_STANJE = { STANJE, FEATURES, byKey: Object.fromEntries(STANJE.map((s) => [s.key, s])) };

  // oznaka (badge) za eno funkcijo
  window.rokSalBadge = function (st, cls) {
    const d = window.ROKSAL_STANJE.byKey[st] || window.ROKSAL_STANJE.byKey.danes;
    return `<span class="st-badge ${d.cls}${cls ? ' ' + cls : ''}">${d.label}</span>`;
  };
})();
