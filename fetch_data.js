const fs = require('fs');
const path = require('path');

const OUTPUT_FILE = path.join(__dirname, 'pokemon_data.json');
const START_ID = 1;
const END_ID = 151;
const CONCURRENCY = 5;

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

async function fetchWithRetry(url, retries = 3, backoff = 1000) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error(`HTTP error! status: ${response.status}`);
      return await response.json();
    } catch (e) {
      console.warn(`[WARN] Failed to fetch ${url}. Attempt ${i + 1}/${retries}. Error: ${e.message}`);
      if (i === retries - 1) throw e;
      await delay(backoff * (i + 1));
    }
  }
}

const typeTranslations = {
  normal: '노말',
  fire: '불꽃',
  water: '물',
  grass: '풀',
  electric: '전기',
  ice: '얼음',
  fighting: '격투',
  poison: '독',
  ground: '땅',
  flying: '비행',
  psychic: '에스퍼',
  bug: '벌레',
  rock: '바위',
  ghost: '고스트',
  dragon: '드래곤',
  steel: '강철',
  fairy: '페어리',
  dark: '악'
};

const evolutionMap = {};
const fetchedChains = new Set();

function traverseChain(node, parentId = null) {
  if (!node) return;
  const currentId = parseInt(node.species.url.split('/').filter(Boolean).pop());
  
  if (!evolutionMap[currentId]) {
    evolutionMap[currentId] = { evolvesFrom: parentId, evolvesTo: [] };
  } else if (parentId && evolutionMap[currentId].evolvesFrom === null) {
    evolutionMap[currentId].evolvesFrom = parentId;
  }

  if (parentId) {
    if (!evolutionMap[parentId].evolvesTo.includes(currentId)) {
      evolutionMap[parentId].evolvesTo.push(currentId);
    }
  }

  for (const nextNode of node.evolves_to) {
    traverseChain(nextNode, currentId);
  }
}

async function fetchEvolutionChain(chainUrl) {
  if (fetchedChains.has(chainUrl)) return;
  fetchedChains.add(chainUrl);
  try {
    const data = await fetchWithRetry(chainUrl);
    traverseChain(data.chain);
  } catch (e) {
    console.error(`[ERROR] Failed to fetch evolution chain from ${chainUrl}: ${e.message}`);
  }
}

async function fetchPokemonData(id) {
  console.log(`[INFO] Fetching Pokemon ID: ${id}...`);
  
  const pokemonUrl = `https://pokeapi.co/api/v2/pokemon/${id}`;
  const speciesUrl = `https://pokeapi.co/api/v2/pokemon-species/${id}`;
  
  const [pokemon, species] = await Promise.all([
    fetchWithRetry(pokemonUrl),
    fetchWithRetry(speciesUrl)
  ]);
  
  // Extract Korean name
  const nameKoObj = species.names.find(n => n.language.name === 'ko');
  const nameKo = nameKoObj ? nameKoObj.name : pokemon.name;
  
  // Extract Korean flavor text (description)
  // Find all Korean entries and clean up control characters
  const koFlavors = species.flavor_text_entries
    .filter(entry => entry.language.name === 'ko')
    .map(entry => entry.flavor_text.replace(/[\n\f\r]/g, ' ').replace(/\s+/g, ' ').trim());
  const description = koFlavors.length > 0 ? koFlavors[koFlavors.length - 1] : '설명이 준비되지 않았습니다.';
  
  // Extract Korean Genus (classification)
  const genusObj = species.genera.find(g => g.language.name === 'ko');
  const genus = genusObj ? genusObj.genus : '알려지지 않음';

  // Extract Types
  const types = pokemon.types.map(t => ({
    nameEn: t.type.name,
    nameKo: typeTranslations[t.type.name] || t.type.name
  }));

  // Extract Stats
  const stats = {
    hp: pokemon.stats.find(s => s.stat.name === 'hp').base_stat,
    attack: pokemon.stats.find(s => s.stat.name === 'attack').base_stat,
    defense: pokemon.stats.find(s => s.stat.name === 'defense').base_stat,
    spAttack: pokemon.stats.find(s => s.stat.name === 'special-attack').base_stat,
    spDefense: pokemon.stats.find(s => s.stat.name === 'special-defense').base_stat,
    speed: pokemon.stats.find(s => s.stat.name === 'speed').base_stat
  };

  // Get high-res official artwork image url
  const imageUrl = `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/other/official-artwork/${id}.png`;

  // Get cry URL (PokeAPI provides it in cries.latest, fallback if not exists)
  const cryUrl = pokemon.cries && pokemon.cries.latest 
    ? pokemon.cries.latest 
    : `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/cries/${id}.ogg`;

  // Fetch evolution chain URL
  if (species.evolution_chain && species.evolution_chain.url) {
    await fetchEvolutionChain(species.evolution_chain.url);
  }

  return {
    id,
    nameKo,
    nameEn: pokemon.name,
    types,
    stats,
    description,
    genus,
    imageUrl,
    cryUrl
  };
}

async function main() {
  const start = Date.now();
  console.log(`[START] Fetching Pokemon data from ${START_ID} to ${END_ID}...`);
  
  const results = [];
  const ids = Array.from({ length: END_ID - START_ID + 1 }, (_, i) => START_ID + i);
  
  // Progress in chunks of CONCURRENCY
  for (let i = 0; i < ids.length; i += CONCURRENCY) {
    const chunk = ids.slice(i, i + CONCURRENCY);
    const chunkPromises = chunk.map(id => 
      fetchPokemonData(id).catch(e => {
        console.error(`[ERROR] Failed completely for ID ${id}: ${e.message}`);
        return null;
      })
    );
    
    const chunkResults = await Promise.all(chunkPromises);
    results.push(...chunkResults.filter(Boolean));
    
    // Tiny delay between chunks to avoid spamming the PokeAPI server
    await delay(300);
  }

  // Add evolution information to each pokemon
  const finalResults = results.map(poke => {
    const evoInfo = evolutionMap[poke.id] || { evolvesFrom: null, evolvesTo: [] };
    return {
      ...poke,
      evolvesFrom: evoInfo.evolvesFrom,
      evolvesTo: evoInfo.evolvesTo
    };
  }).sort((a, b) => a.id - b.id);

  fs.writeFileSync(OUTPUT_FILE, JSON.stringify(finalResults, null, 2), 'utf8');
  
  const duration = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`[SUCCESS] Wrote ${finalResults.length} pokemon to ${OUTPUT_FILE} in ${duration}s!`);
}

main().catch(err => {
  console.error('[CRITICAL] Process failed:', err);
});
