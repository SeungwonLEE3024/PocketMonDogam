// Global Application State
let pokemonList = [];
let favorites = [];
let dreamTeam = [];

// Filters State
let searchQuery = '';
let selectedType = 'all';
let viewMode = 'all'; // 'all' or 'favorites'

// DOM Elements
const pokemonGrid = document.getElementById('pokemonGrid');
const searchInput = document.getElementById('searchInput');
const typeFilters = document.getElementById('typeFilters');
const modeAllBtn = document.getElementById('modeAllBtn');
const modeFavsBtn = document.getElementById('modeFavsBtn');
const dreamTeamSlots = document.getElementById('dreamTeamSlots');

// Modal Elements
const modalOverlay = document.getElementById('detailModalOverlay');
const modalCloseBtn = document.getElementById('modalCloseBtn');
const modalImg = document.getElementById('modalImg');
const modalSoundBtn = document.getElementById('modalSoundBtn');
const modalTeamBtn = document.getElementById('modalTeamBtn');
const modalId = document.getElementById('modalId');
const modalGenus = document.getElementById('modalGenus');
const modalNameKo = document.getElementById('modalNameKo');
const modalNameEn = document.getElementById('modalNameEn');
const modalFavBtn = document.getElementById('modalFavBtn');
const modalTypes = document.getElementById('modalTypes');
const modalDesc = document.getElementById('modalDesc');
const modalStats = document.getElementById('modalStats');
const evolutionChain = document.getElementById('evolutionChain');

let activePokemonId = null;

// Initialize Application
async function init() {
  try {
    // Load local storage data
    favorites = JSON.parse(localStorage.getItem('pokedex_favorites')) || [];
    dreamTeam = JSON.parse(localStorage.getItem('pokedex_dream_team')) || [];
    
    // Fetch precompiled Pokemon data
    const response = await fetch('pokemon_data.json');
    if (!response.ok) throw new Error('Failed to load pokemon data.');
    pokemonList = await response.json();
    
    // Render initial views
    renderPokemonGrid();
    renderDreamTeam();
    setupEventListeners();
  } catch (error) {
    console.error('Initialization error:', error);
    pokemonGrid.innerHTML = `
      <div class="empty-grid-msg">
        <i class="fa-solid fa-triangle-exclamation" style="font-size: 2rem; color: #ff4d4f; margin-bottom: 1rem;"></i>
        <p>데이터를 불러오지 못했습니다. fetch_data.js가 먼저 실행되었는지 확인해 주세요.</p>
      </div>
    `;
  }
}

// Render Pokemon Grid based on search and filters
function renderPokemonGrid() {
  pokemonGrid.innerHTML = '';
  
  const filtered = pokemonList.filter(pokemon => {
    // 1. Search filter (match Korean name, English name, or ID)
    const matchesSearch = 
      pokemon.nameKo.includes(searchQuery) || 
      pokemon.nameEn.toLowerCase().includes(searchQuery.toLowerCase()) ||
      pokemon.id.toString() === searchQuery;
      
    // 2. Type filter
    const matchesType = 
      selectedType === 'all' || 
      pokemon.types.some(t => t.nameEn === selectedType);
      
    // 3. View Mode filter (Favorites)
    const matchesMode = 
      viewMode === 'all' || 
      favorites.includes(pokemon.id);
      
    return matchesSearch && matchesType && matchesMode;
  });

  if (filtered.length === 0) {
    pokemonGrid.innerHTML = `
      <div class="empty-grid-msg">
        <i class="fa-regular fa-folder-open" style="font-size: 2rem; margin-bottom: 1rem;"></i>
        <p>조건에 맞는 포켓몬이 없습니다.</p>
      </div>
    `;
    return;
  }

  filtered.forEach(pokemon => {
    const isFav = favorites.includes(pokemon.id);
    const card = document.createElement('div');
    card.className = 'pokemon-card';
    card.style.setProperty('--type-color', `var(--type-${pokemon.types[0].nameEn})`);
    card.style.setProperty('--type-color-rgb', `var(--type-${pokemon.types[0].nameEn}-rgb)`);
    
    // Format padded ID
    const paddedId = `#${pokemon.id.toString().padStart(3, '0')}`;
    
    // Type badges markup
    const typeBadges = pokemon.types.map(t => 
      `<span class="type-badge" style="--type-color: var(--type-${t.nameEn})">${t.nameKo}</span>`
    ).join('');

    card.innerHTML = `
      <span class="pokemon-id">${paddedId}</span>
      <button class="card-favorite-btn ${isFav ? 'active' : ''}" data-id="${pokemon.id}">
        <i class="${isFav ? 'fa-solid' : 'fa-regular'} fa-star"></i>
      </button>
      <div class="pokemon-image-container">
        <img src="${pokemon.imageUrl}" alt="${pokemon.nameKo}" loading="lazy">
      </div>
      <h3 class="pokemon-name">${pokemon.nameKo}</h3>
      <span class="pokemon-genus">${pokemon.genus}</span>
      <div class="pokemon-types">${typeBadges}</div>
    `;
    
    // Card details navigation
    card.addEventListener('click', (e) => {
      // Ignore click if favorite button was clicked
      if (e.target.closest('.card-favorite-btn')) return;
      openModal(pokemon.id);
    });
    
    // Card favorite toggle
    const favBtn = card.querySelector('.card-favorite-btn');
    favBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      toggleFavorite(pokemon.id);
    });
    
    pokemonGrid.appendChild(card);
  });
}

// Render Dream Team slots
function renderDreamTeam() {
  const slots = dreamTeamSlots.querySelectorAll('.team-slot');
  
  slots.forEach((slot, index) => {
    const id = dreamTeam[index];
    if (id) {
      const pokemon = pokemonList.find(p => p.id === id);
      if (pokemon) {
        slot.className = 'team-slot filled';
        slot.style.setProperty('--type-color', `var(--type-${pokemon.types[0].nameEn})`);
        slot.style.setProperty('--type-color-rgb', `var(--type-${pokemon.types[0].nameEn}-rgb)`);
        
        slot.innerHTML = `
          <img src="${pokemon.imageUrl}" alt="${pokemon.nameKo}">
          <button class="remove-slot-btn" data-index="${index}"><i class="fa-solid fa-xmark"></i></button>
        `;
        
        // Remove button click
        slot.querySelector('.remove-slot-btn').addEventListener('click', (e) => {
          e.stopPropagation();
          removeFromDreamTeam(index);
        });
        
        // Slot click to view details
        slot.addEventListener('click', () => {
          openModal(pokemon.id);
        }, { once: true }); // Avoid double listener issues
      }
    } else {
      slot.className = 'team-slot';
      slot.style.removeProperty('--type-color');
      slot.style.removeProperty('--type-color-rgb');
      slot.innerHTML = `<span class="empty-icon"><i class="fa-solid fa-plus"></i></span>`;
    }
  });
}

// Toggle Favorite Status
function toggleFavorite(id) {
  const index = favorites.indexOf(id);
  if (index === -1) {
    favorites.push(id);
  } else {
    favorites.splice(index, 1);
  }
  
  localStorage.setItem('pokedex_favorites', JSON.stringify(favorites));
  renderPokemonGrid();
  
  // If modal is open, sync modal favorite button
  if (activePokemonId === id) {
    const isFav = favorites.includes(id);
    modalFavBtn.className = `modal-favorite-btn ${isFav ? 'active' : ''}`;
    modalFavBtn.querySelector('i').className = `${isFav ? 'fa-solid' : 'fa-regular'} fa-star`;
  }
}

// Add/Remove from Dream Team
function toggleDreamTeam(id) {
  const index = dreamTeam.indexOf(id);
  if (index !== -1) {
    // Remove
    dreamTeam.splice(index, 1);
    localStorage.setItem('pokedex_dream_team', JSON.stringify(dreamTeam));
    renderDreamTeam();
    updateModalTeamButton(id);
  } else {
    // Add
    if (dreamTeam.length >= 6) {
      alert('드림팀은 최대 6마리까지만 구성할 수 있습니다! 기존 포켓몬을 먼저 제외해 주세요.');
      return;
    }
    dreamTeam.push(id);
    localStorage.setItem('pokedex_dream_team', JSON.stringify(dreamTeam));
    renderDreamTeam();
    updateModalTeamButton(id);
  }
}

function removeFromDreamTeam(index) {
  dreamTeam.splice(index, 1);
  localStorage.setItem('pokedex_dream_team', JSON.stringify(dreamTeam));
  renderDreamTeam();
  if (activePokemonId) {
    updateModalTeamButton(activePokemonId);
  }
}

function updateModalTeamButton(id) {
  const isInTeam = dreamTeam.includes(id);
  modalTeamBtn.innerHTML = isInTeam 
    ? `<i class="fa-solid fa-minus"></i> 드림팀 제외`
    : `<i class="fa-solid fa-plus"></i> 드림팀 합류`;
  modalTeamBtn.style.background = isInTeam ? 'rgba(239, 68, 68, 0.2)' : 'rgba(255, 255, 255, 0.05)';
  modalTeamBtn.style.borderColor = isInTeam ? '#ef4444' : 'var(--panel-border)';
}

// Modal Control Logic
function openModal(id) {
  const pokemon = pokemonList.find(p => p.id === id);
  if (!pokemon) return;

  activePokemonId = id;
  const isFav = favorites.includes(id);
  
  // Set main modal color theme based on pokemon type
  const primaryType = pokemon.types[0].nameEn;
  modalContent.style.setProperty('--type-color', `var(--type-${primaryType})`);
  modalContent.style.setProperty('--type-color-rgb', `var(--type-${primaryType}-rgb)`);
  modalContent.style.setProperty('--type-glow', `rgba(var(--type-${primaryType}-rgb), 0.4)`);

  // Fill visual details
  modalImg.src = pokemon.imageUrl;
  modalImg.alt = pokemon.nameKo;
  modalId.innerText = `#${pokemon.id.toString().padStart(3, '0')}`;
  modalGenus.innerText = pokemon.genus;
  modalNameKo.innerText = pokemon.nameKo;
  modalNameEn.innerText = pokemon.nameEn;
  modalDesc.innerText = pokemon.description;
  
  // Favorite state
  modalFavBtn.className = `modal-favorite-btn ${isFav ? 'active' : ''}`;
  modalFavBtn.querySelector('i').className = `${isFav ? 'fa-solid' : 'fa-regular'} fa-star`;
  
  // Team button state
  updateModalTeamButton(id);

  // Sound trigger
  modalSoundBtn.onclick = () => {
    const audio = new Audio(pokemon.cryUrl);
    audio.volume = 0.4;
    audio.play().catch(err => console.log('Audio playback failed:', err));
  };
  
  // Team toggle trigger
  modalTeamBtn.onclick = () => toggleDreamTeam(id);

  // Render type badges
  modalTypes.innerHTML = pokemon.types.map(t => 
    `<span class="type-badge" style="--type-color: var(--type-${t.nameEn})">${t.nameKo}</span>`
  ).join('');

  // Render Stats with animation delay
  renderStats(pokemon.stats);

  // Render Evolution Chain
  renderEvolution(id);

  // Open modal animation
  modalOverlay.classList.add('active');
  document.body.style.overflow = 'hidden';
}

function renderStats(stats) {
  const statLabelsKo = {
    hp: '체력 (HP)',
    attack: '공격력',
    defense: '방어력',
    spAttack: '특수공격',
    spDefense: '특수방어',
    speed: '스피드'
  };

  modalStats.innerHTML = '';
  
  Object.entries(stats).forEach(([key, val]) => {
    const label = statLabelsKo[key] || key;
    // Capping progress bar percentage at 160 as average max base stat for aesthetics
    const percentage = Math.min(100, Math.round((val / 160) * 100));
    
    const row = document.createElement('div');
    row.className = 'stat-row';
    row.innerHTML = `
      <span class="stat-label">${label}</span>
      <span class="stat-value">${val}</span>
      <div class="stat-bar-container">
        <div class="stat-bar" style="width: 0%"></div>
      </div>
    `;
    modalStats.appendChild(row);
    
    // Micro-delay to trigger width animation
    setTimeout(() => {
      const bar = row.querySelector('.stat-bar');
      if (bar) bar.style.width = `${percentage}%`;
    }, 100);
  });
}

function renderEvolution(pokemonId) {
  evolutionChain.innerHTML = '';
  const stages = getEvolutionStages(pokemonId);
  
  if (stages.length <= 1) {
    evolutionChain.innerHTML = '<span style="color: var(--text-muted); font-size: 0.9rem;">진화 정보가 없는 포켓몬입니다.</span>';
    return;
  }

  stages.forEach((stage, sIdx) => {
    // Container for stage node
    const stageContainer = document.createElement('div');
    stageContainer.style.display = 'flex';
    stageContainer.style.flexDirection = 'column';
    stageContainer.style.gap = '0.5rem';
    
    stage.forEach(poke => {
      const node = document.createElement('div');
      node.className = `evolution-node ${poke.id === pokemonId ? 'active-evo' : ''}`;
      node.style.setProperty('--type-color', `var(--type-${poke.types[0].nameEn})`);
      node.style.setProperty('--type-color-rgb', `var(--type-${poke.types[0].nameEn}-rgb)`);
      
      node.innerHTML = `
        <img src="${poke.imageUrl}" alt="${poke.nameKo}">
        <span>${poke.nameKo}</span>
      `;
      
      node.addEventListener('click', () => {
        openModal(poke.id);
      });
      
      stageContainer.appendChild(node);
    });

    evolutionChain.appendChild(stageContainer);
    
    // Add arrow if not the last stage
    if (sIdx < stages.length - 1) {
      const arrow = document.createElement('div');
      arrow.className = 'evolution-arrow';
      arrow.innerHTML = '<i class="fa-solid fa-chevron-right"></i>';
      evolutionChain.appendChild(arrow);
    }
  });
}

// Compile linear or branched evolution stages using parent links
function getEvolutionStages(pokemonId) {
  let current = pokemonList.find(p => p.id === pokemonId);
  if (!current) return [];

  // 1. Traverse upwards to find root ancestor
  let root = current;
  while (root.evolvesFrom) {
    const parent = pokemonList.find(p => p.id === root.evolvesFrom);
    if (!parent) break;
    root = parent;
  }

  // 2. Compile stages using root
  const stage1 = [root];
  
  // Stage 2 children
  const stage2 = (root.evolvesTo || [])
    .map(id => pokemonList.find(p => p.id === id))
    .filter(Boolean);
    
  // Stage 3 children
  const stage3 = [];
  stage2.forEach(p => {
    (p.evolvesTo || []).forEach(id => {
      const child = pokemonList.find(p => p.id === id);
      if (child) stage3.push(child);
    });
  });

  // Filter stages containing elements
  return [stage1, stage2, stage3].filter(stage => stage.length > 0);
}

function closeModal() {
  modalOverlay.classList.remove('active');
  document.body.style.overflow = '';
  activePokemonId = null;
}

// Setup Event Listeners
function setupEventListeners() {
  // Search input matching
  searchInput.addEventListener('input', (e) => {
    searchQuery = e.target.value.trim();
    renderPokemonGrid();
  });

  // Type filter buttons clicking
  typeFilters.addEventListener('click', (e) => {
    const btn = e.target.closest('.type-btn');
    if (!btn) return;
    
    typeFilters.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    
    selectedType = btn.dataset.type;
    renderPokemonGrid();
  });

  // Mode All Button Clicking
  modeAllBtn.addEventListener('click', () => {
    modeFavsBtn.classList.remove('active');
    modeAllBtn.classList.add('active');
    viewMode = 'all';
    renderPokemonGrid();
  });

  // Mode Favorites Button Clicking
  modeFavsBtn.addEventListener('click', () => {
    modeAllBtn.classList.remove('active');
    modeFavsBtn.classList.add('active');
    viewMode = 'favorites';
    renderPokemonGrid();
  });

  // Modal close handlers
  modalCloseBtn.addEventListener('click', closeModal);
  modalOverlay.addEventListener('click', (e) => {
    if (e.target === modalOverlay) closeModal();
  });
  
  // Key press escape to close modal
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') closeModal();
  });
  
  // Favorites toggle sync from Modal Star button
  modalFavBtn.addEventListener('click', () => {
    if (activePokemonId) toggleFavorite(activePokemonId);
  });
}

// Start app
init();
