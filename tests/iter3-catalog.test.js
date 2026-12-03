// Iteracija 3 · B12: revija ujemanja kataloga profilov in zaloge materialov
// Zagon: node tests/iter3-catalog.test.js
const assert = require('assert');
const C = require('../public/catalog-audit.js');

// 1) aktivni profil brez materialne vrstice → napaka (BOM brez blaga)
let r = C.audit({
  profiles: [{ key: 'D150-BAR', code: 'D150-BAR', name: 'Deska 150×25', family: 'deska', active: 1 }],
  materials: [],
});
assert.strictEqual(r.ok, false);
assert(r.errors.some((e) => e.code === 'missing-mapping'), 'manjka vezava profila na zalogo');

// 2) ujemanje po šifri SKU → napake ni za ta profil
r = C.audit({
  profiles: [{ key: 'D150-BAR', code: 'D150-BAR', name: 'Deska 150×25', family: 'deska', active: 1 }],
  materials: [{ id: 1, sku: 'D150-BAR', name: 'Deska WoodCore 150×25 – palica 4 m', unit: 'kos', stock: 8, min_stock: 0 }],
});
assert(!r.errors.some((e) => e.code === 'missing-mapping'), 'ujemanje po SKU odpravi napako');

// 3) palica z enoto kos → opozorilo za enoto; nizka zaloga → opozorilo
r = C.audit({
  profiles: [],
  materials: [
    { id: 2, sku: 'D90-BAR', name: 'WoodCore deska 90×25 – palica 3 m', unit: 'kos', stock: 3, min_stock: 15 },
  ],
});
assert(r.warnings.some((w) => w.code === 'unit-mismatch'), 'palica / enota kos je dvomljiva');
assert(r.warnings.some((w) => w.code === 'low-stock'), 'zaloga pod minimumom');

// 4) podvojena šifra → napaka
r = C.audit({
  profiles: [],
  materials: [
    { id: 3, sku: 'SP-KOS', name: 'Spona', unit: 'kos', stock: 10, min_stock: 0 },
    { id: 4, sku: 'SP-KOS', name: 'Spona (dvojna vrstica)', unit: 'kos', stock: 2, min_stock: 0 },
  ],
});
assert(r.errors.some((e) => e.code === 'duplicate-sku'), 'podvojena šifra je napaka');

// 5) miren, usklajen nabor
r = C.audit({
  profiles: [{ key: 'WC-TER-140-H', code: 'WC-TER-140-H', name: 'Terasa hrast', family: 'deska', active: 1 }],
  materials: [{ id: 5, sku: 'WC-TER-140-H', name: 'WoodCore terasa 140×25 hrast', unit: 'm²', stock: 320, min_stock: 80 }],
});
assert.strictEqual(r.ok, true);
assert.strictEqual(r.summary.missing, 0);

console.log('✅ iter3-catalog.test.js — manjkajoče vezave, enote, minimumi, dvojne šifre');
