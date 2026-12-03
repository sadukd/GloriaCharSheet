import fs from 'node:fs';

const genes = JSON.parse(fs.readFileSync('src/catalogs/genes.json', 'utf8'));
const implants = JSON.parse(fs.readFileSync('src/catalogs/implants.json', 'utf8'));
const normalize = (value) => value.normalize('NFKC').replace(/ё/g, 'е').replace(/[«»“”]/g, '"').replace(/\s+/g, ' ').trim().toLocaleLowerCase('ru');
const cyrillicLetters = [...'абвгдеёжзийклмнопрстуфхцчшщъыьэюя'];
const latinLetters = 'a b v g d e yo zh z i y k l m n o p r s t u f kh ts ch sh shch "" y "" e yu ya'.split(' ');
const transliteration = Object.fromEntries(cyrillicLetters.map((letter, index) => [letter, latinLetters[index]]));
function slug(value) {
  return normalize(value).replace(/[а-я]/gu, (letter) => transliteration[letter] ?? letter).replace(/[^a-z0-9]+/gu, '-').replace(/^-|-$/gu, '');
}
const find = (catalog, name, category) => {
  const found = catalog.find((entry) => normalize(entry.name) === normalize(name));
  if (!found) throw new Error(`Unknown ${category} option: ${name}`);
  return found.id;
};
const geneGrant = (name) => ({ type: 'gene', id: find(genes, name, 'gene') });
const implantGrant = (name) => ({ type: 'implant', id: find(implants, name, 'implant') });
const tritGrant = (amount) => ({ type: 'trits', amount });
const stateGrant = (id, amount) => ({ type: 'speciesState', id, amount });
const resourceGrant = (values) => ({ type: 'resource', values });
const option = (id, label, grants) => ({ id: slug(id), label, grants });
const pick = (id, title, count, choices, compensation, legacyChoice, bounds = {}) => ({
  id, title, count, minSelections: bounds.min ?? count, maxSelections: bounds.max ?? count,
  ...(legacyChoice ? { legacyChoice } : {}),
  options: [
    ...choices.map(([label, grants]) => option(label, label, grants)),
    ...(compensation ? [option('compensation', compensation.label, compensation.grants)] : []),
  ],
});
const chooseGene = (id, choices, amount = 100, bounds) => pick(id, 'Дополнительная генетическая модификация', 1,
  choices.map((name) => [name, [geneGrant(name)]]), { label: `Компенсация ${amount} TR`, grants: [tritGrant(amount)] }, 'genetic', bounds);
const chooseImplant = (id, choices, amount = 75, count = 1, perChoice = false, extraCompensation = {}) => pick(id, 'Киберимплант', count,
  choices.map((name) => [name, [implantGrant(name)]]), {
    label: perChoice ? `${amount} TR за отказ от выбора` : `Компенсация ${amount} TR`,
    grants: [tritGrant(amount), ...(extraCompensation.resources ? [resourceGrant(extraCompensation.resources)] : [])],
  }, 'implant');
const bundles = (id, title, count, options, compensation) => pick(id, title, count, options, compensation, undefined);

const raceInfo = [
  { index: 1, id: 'alchemist', name: 'Алхимики', genes: ['toxin-resistance','regeneration','antiseptic-sweat-glands','filtering-membranes','psychological-plasticity','accelerated-metabolism'], rules: [chooseGene('genetic-choice',['Биолюминесценция','Хроматофоры','Улучшенное обоняние'])], unresolvedRules: [{ id: 'high-form', questionId: 'Q05', text: '«ВЫСШАЯ ФОРМА ЖИЗНИ»: можно убрать до 6 имеющихся генетических модификаций и за каждые 2 выбрать генную модификацию из отдельного списка. Допустимость нечётного числа удалений и правила обмена требуют уточнения. Варианты включают симбиотов и определения, которых нет в утверждённом каталоге генов; они не устанавливаются автоматически.' }] },
  { index: 2, id: 'helion', name: 'Гелионии', genes: ['skeletal-reduction','exothermy','lung-hypertrophy','light-absorbing-pigment','radiation-resistance','vascularization'], rules: [chooseGene('genetic-choice',['Инфракрасное зрение','Психологическая пластичность','Биолюминесценция']),chooseImplant('implant-choice',['Магнитные захваты','Датчик радиационного фона','Терморегуляционный стабилизатор'])] },
  { index: 3, id: 'gravitant', name: 'Гравитанцы', genes: ['reinforced-osteosynthesis','muscle-hypertrophy','slow-muscle-fibers','elastic-ligaments','thickened-epidermis','lung-reduction'], rules: [chooseGene('genetic-choice',['Жировая термопрослойка','Роговые пластины']),chooseImplant('implant-choice',['Гидравлические мышечные усилители','Встроенный сканер окружающей среды','Субдермальные бронепластины'])], unresolvedRules: [{ id: 'beer-symbiote', questionId: 'Q06', text: 'Уникальная адаптация «Пивной симбиот» описана как кишечная бактериальная культура: удваивает калории, получаемые из пищи, и требует +50 г элементов в сутки. Неясно, является ли она удаляемым геном или расовой способностью; симбиоты не автоматизируются до уточнения.' }] },
  { index: 4, id: 'ignis', name: 'Игнисы', genes: ['exothermy','condenser-thermoplates','thickened-epidermis','light-absorbing-pigment','toxin-resistance'], rules: [chooseGene('genetic-choice',['Биолюминесценция','Регенерация','Ядовитое дыхание']),chooseImplant('implant-choice',['Эндорфиновый диффузор','Привод для скрытого оружия','Имитатор голоса'])], abilities: ['ignis-intrusive-thoughts'] },
  { index: 5, id: 'carbide', name: 'Карбиды', genes: ['biochemical-metabolism','keratin-inclusions','thickened-epidermis','filtering-membranes','toxin-resistance','light-absorbing-pigment'], rules: [chooseGene('genetic-choice',['Усиленный остеосинтез','Психологическая пластичность']),chooseImplant('implant-choice',['Подкожный тактильный сенсор','Система экстренного мышечного спазма','Нейронный интерфейс «Мост»'])], abilities: ['carbide-faceted-diamond'] },
  { index: 6, id: 'cosmopolitan', name: 'Космополиты', genes: [], rules: [chooseGene('genetic-choice',['Психологическая пластичность','Улучшенное обоняние','Замедленный метаболизм']),chooseImplant('implant-choice',['Встроенный комм-линк','Нейронный интерфейс «Мост»','Инфракрасный детектор','Ремкомплект'],75,2,true)], abilities: ['cosmopolitan-six-handshakes'], initialSpeciesState: { contacts: 3 } },
  { index: 7, id: 'cryonid', name: 'Криониды', genes: ['insulating-coat','cryoprotective-proteins','lung-hypertrophy','oxygen-catalyst','infrared-vision','slow-muscle-fibers'], rules: [chooseGene('genetic-choice',['Жировая термопрослойка','Избирательный гибернационный метаболизм','Усиленный остеосинтез']),chooseImplant('implant-choice',['Терморегуляционный стабилизатор','Акустический локатор','Виброклинки','Гемодиализный фильтр-рекуператор'])] },
  { index: 8, id: 'mechanic', name: 'Механики', implants: ['hemodialysis-recovery-filter','thermoregulatory-stabilizer','optical-eye-suite','environment-scanner','subdermal-armor-plates','atp-converter'], rules: [bundles('implant-sets','Комплекты киберимплантов',2,[
    ['Титановый эндоскелет + Гидравлические мышечные усилители',[implantGrant('Титановый эндоскелет'),implantGrant('Гидравлические мышечные усилители')]],
    ['Виброклинки + Привод для скрытого оружия',[implantGrant('Виброклинки'),implantGrant('Привод для скрытого оружия')]],
    ['Обонятельный хроматограф + Акустический локатор',[implantGrant('Обонятельный хроматограф'),implantGrant('Акустический локатор')]],
  ],{ label:'Отказаться от комплекта', grants:[tritGrant(70),resourceGrant({stabilitMg:250})] })], unresolvedRules: [{ id: 'repair-kit-set', questionId: 'Q16', text: 'Один из стартовых комплектов указан как «Ремкомплект + Инструментальный отсек в голени». В каталоге есть «Ремкомплект» и «Тайный отсек в голени»; их тождество не подтверждено, поэтому комплект не создаёт импланты автоматически.' }] },
  { index: 9, id: 'oceanid', name: 'Океаниды', genes: ['gills','webbing-fins','thickened-epidermis','cryoprotective-proteins','light-absorbing-pigment','polarized-vision'], rules: [chooseGene('genetic-choice',['Биолюминесценция','Улучшенное обоняние','Гидрофобная секреция']),chooseImplant('implant-choice',['Встроенный комм-линк','Ингаляционный микрокомпрессор','Акустический локатор'])], abilities: ['oceanid-speech-of-depths'] },
  { index: 10, id: 'gardener', name: 'Садоводы', genes: ['toxin-resistance','accelerated-metabolism','ultraviolet-vision','chemoreception','antiseptic-sweat-glands','psychological-plasticity'], rules: [chooseGene('genetic-choice',['Регенерация','Улучшенное обоняние','Биолюминесценция']),chooseImplant('implant-choice',['Встроенный сканер окружающей среды','Терморегуляционный стабилизатор','Ремкомплект'])], abilities: ['gardener-gatherer-instinct'] },
  { index: 11, id: 'siphon', name: 'Сифон (Пустынник)', genes: ['condenser-thermoplates','light-absorbing-pigment','thickened-epidermis','filtering-membranes','toxin-resistance','slow-metabolism'], implants: ['atp-converter'], rules: [chooseGene('genetic-choice',['Магнитное чувство','Хроматофоры','Экзотермия']),chooseImplant('implant-choice',['Инфракрасный детектор','Терморегуляционный стабилизатор','Встроенный сканер окружающей среды']),pick('neurocomputer-choice','Нейрокомпьютер',0,[['Нейрокомпьютер',[implantGrant('Нейрокомпьютер')]]],undefined,'neurocomputer',{min:0,max:1})] },
  { index: 12, id: 'umbr', name: 'Умбры', genes: ['cryoprotective-proteins','insulating-coat','radiation-resistance','slow-metabolism','infrared-vision'], rules: [chooseGene('genetic-choice',['Психологическая пластичность','Эхолокация','Токсиноустойчивость']),chooseImplant('implant-choice',['Датчик радиационного фона','Встроенный комм-линк','Кабельные щупальца'])], abilities: ['umbr-silent-vacuum'], unresolvedRules: [{ id: 'radiotrophic-metabolism', questionId: 'Q06', text: 'Материалы вида описывают потребность в радиотрофном метаболизме и уникальную адаптацию, но не определяют её как ген или расовую способность. Автоматический эффект не применяется до уточнения.' }] },
  { index: 13, id: 'guardian', name: 'Хранители', genes: [], rules: [chooseImplant('implant-choice',['Встроенный комм-линк','Оптокомплект','Биомеханическая печень','Терморегуляционный стабилизатор'],75,2,true)], abilities: ['guardian-pure-genotype'] },
];

const species = raceInfo.map((race) => {
  const source = fs.readFileSync(`docs/races/${race.index}.md`, 'utf8');
  const firstText = source.split(/\r?\n/u).map((line) => line.replace(/^# Адаптация\s*/u, '').trim()).find((line) => line && !line.startsWith('#')) ?? '';
  const description = firstText.split(/\*?\*?Базовые генетические модификации/u)[0].replace(/^\*\*/u, '').trim();
  const personalitySection = source.split(/# Типичные черты характера/u)[1]?.split(/# При создании/u)[0] ?? '';
  const personalityTraits = [...personalitySection.matchAll(/\*\*([^*]+)\*\*/gu)].map((match) => match[1].replace(/:$/u, '').trim());
  return {
    id: race.id, name: race.name, description,
    innateGeneIds: race.genes ?? [], innateImplantIds: (race.implants ?? []).map((id) => implants.find((implant) => implant.id === id)?.id ?? id),
    personalityTraits,
    creationRules: race.rules ?? [],
    abilityIds: race.abilities ?? [],
    initialSpeciesState: race.initialSpeciesState ?? {},
    unresolvedRules: race.unresolvedRules ?? [],
  };
});
fs.writeFileSync('src/catalogs/species.json', `${JSON.stringify(species, null, 2)}\n`);
