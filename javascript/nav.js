document.addEventListener('DOMContentLoaded', async function () {
    let user = null;
    try {
      const userData = localStorage.getItem("user");
      user = userData ? JSON.parse(userData) : null;
    } catch (err) {
      console.error("Failed to parse user from localStorage:", err);
    }

    if (user && user.picture) {
      // Login selectors
      const loginSelectors = [
        'nav a[href*="/components/login"]',          // Desktop nav
        'nav a[href$="/login.html"]',                // Local component navs
        '#mobileMenu a[href*="/components/login"]',  // Mobile menu
        '#mobileMenu a[href$="/login.html"]',        // Local component mobile navs
        '.auth-link'                                  // Fallback for mobile
      ];
      
      // Find all login links
      const loginLinks = [];
      loginSelectors.forEach(selector => {
        const elements = document.querySelectorAll(selector);
        elements.forEach(el => loginLinks.push(el));
      });

      function createProfileComponent(isMobile = false) {
          const profileWrapper = document.createElement("div");
          profileWrapper.className = isMobile ? "relative w-full" : "relative";

          const profileImg = document.createElement("img");
          profileImg.src = user.picture;
          profileImg.alt = user.name;
          profileImg.title = user.name;
          profileImg.className = isMobile 
              ? "h-12 w-12 rounded-full object-cover cursor-pointer mx-auto ring-2 ring-gray-200 hover:ring-gray-300 transition-all"
              : "h-10 w-10 rounded-full object-cover cursor-pointer ring-2 ring-gray-200 hover:ring-gray-300 transition-all";

          const dropdown = document.createElement("div");
          dropdown.className = isMobile
              ? "hidden mt-3 w-full bg-white rounded-xl shadow-lg border border-gray-100 overflow-hidden"
              : "hidden absolute right-0 mt-3 w-56 bg-white rounded-xl shadow-xl border border-gray-100 overflow-hidden z-50";

          dropdown.innerHTML = `
            <!-- Menu Items -->
              <div class="py-1">
                  <a href="/components/profile.html" class="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors group">
                      <span class="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 group-hover:bg-gray-200 transition-colors">
                          <i data-feather="user" class="w-4 h-4 text-gray-500"></i>
                      </span>
                      <span class="font-medium">Profile</span>
                  </a>
                  
                  <a href="#" id="storeLink" class="flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-gray-50 hover:text-gray-900 transition-colors group">
                      <span class="w-8 h-8 flex items-center justify-center rounded-lg bg-gray-100 group-hover:bg-gray-200 transition-colors">
                          <i data-feather="shopping-bag" class="w-4 h-4 text-gray-500"></i>
                      </span>
                      <span class="font-medium">Loading...</span>
                  </a>
              </div>
              
              <!-- Divider -->
              <div class="border-t border-gray-100"></div>
              
              <!-- Logout -->
              <div class="py-1">
                  <button id="logoutBtn${isMobile ? 'Mobile' : ''}" class="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-red-600 hover:bg-red-50 transition-colors group">
                      <span class="w-8 h-8 flex items-center justify-center rounded-lg bg-red-50 group-hover:bg-red-100 transition-colors">
                          <i data-feather="log-out" class="w-4 h-4 text-red-500"></i>
                      </span>
                      <span class="font-medium">Sign Out</span>
                  </button>
              </div>
          `;

          profileImg.tabIndex = 0;
          profileImg.setAttribute('role', 'button');
          profileImg.setAttribute('aria-label', 'Open account menu');
          profileImg.setAttribute('aria-expanded', 'false');

          profileImg.addEventListener('keydown', (e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  profileImg.click();
              } else if (e.key === 'Escape') {
                  dropdown.classList.add('hidden');
                  profileImg.setAttribute('aria-expanded', 'false');
              }
          });

          profileImg.addEventListener('click', (e) => {
              e.stopPropagation();
              dropdown.classList.toggle('hidden');
              profileImg.setAttribute('aria-expanded', String(!dropdown.classList.contains('hidden')));
          });

          dropdown.querySelector(`#logoutBtn${isMobile ? 'Mobile' : ''}`).addEventListener('click', async () => {
              try {
                await fetch('http://localhost:5000/api/auth/logout', {
                method: 'POST',
                credentials: 'include'
                });
                localStorage.removeItem("user");
                localStorage.removeItem("store");
                localStorage.removeItem("recentlyViewed");
              } catch (err) {
                  console.error("Failed to remove user from localStorage:", err);
              }
              window.location.href = '../index.html';
          });

          profileWrapper.appendChild(profileImg);
          profileWrapper.appendChild(dropdown);

          // Close dropdown when clicking outside
          document.addEventListener('click', (e) => {
              if (!profileWrapper.contains(e.target)) {
                  dropdown.classList.add('hidden');
                  profileImg.setAttribute('aria-expanded', 'false');
              }
          });

          // Fetch store status and update link
          fetch(`http://localhost:5000/api/stores/${encodeURIComponent(user.id)}/exists`)
              .then(res => res.json())
              .then(result => {
                  const storeLink = dropdown.querySelector('#storeLink');
                  const hasStore = result.hasStore;
                  const iconHtml = hasStore 
                      ? '<i data-feather="layout" class="w-4 h-4 text-gray-500"></i>'
                      : '<i data-feather="plus-circle" class="w-4 h-4 text-gray-500"></i>';
                  
                  storeLink.querySelector('span').innerHTML = iconHtml;
                  storeLink.href = hasStore ? '/components/dashboard.html' : '/components/createStore.html';
                  storeLink.querySelector('span:last-child').textContent = hasStore ? 'Dashboard' : 'Create Store';
                  
                  // Re-run feather for the new icon
                  if (typeof feather !== 'undefined') feather.replace();
              })
              .catch(err => {
                  console.error("Failed to check store existence:", err);
                  const storeLink = dropdown.querySelector('#storeLink');
                  storeLink.querySelector('span').innerHTML = '<i data-feather="plus-circle" class="w-4 h-4 text-gray-500"></i>';
                  storeLink.href = '/components/createStore.html';
                  storeLink.querySelector('span:last-child').textContent = 'Create Store';
                  if (typeof feather !== 'undefined') feather.replace();
              });

          return profileWrapper;
      }

      // Replace desktop nav login link
      const desktopNav = document.querySelector('nav');
      if (desktopNav) {
        const desktopLogin = desktopNav.querySelector('a[href*="/components/login"]');
        if (desktopLogin) {
          const desktopProfile = createProfileComponent(false);
          desktopLogin.replaceWith(desktopProfile);
          
          // Close dropdown when clicking outside (desktop)
          document.addEventListener('click', (e) => {
            if (!desktopProfile.contains(e.target)) {
              desktopProfile.querySelector('div:last-child').classList.add('hidden');
            }
          });
        }
      }

      // Replace mobile menu login link
      const mobileMenu = document.getElementById('mobileMenu');
      if (mobileMenu) {
        const mobileLogin = mobileMenu.querySelector('a[href*="/components/login"]') || 
                           mobileMenu.querySelector('.auth-link');
        if (mobileLogin) {
          const mobileProfile = createProfileComponent(true);
          
          // Wrap in div for mobile layout
          const wrapper = document.createElement('div');
          wrapper.className = "flex flex-col items-center py-4";
          wrapper.appendChild(mobileProfile);
          
          mobileLogin.replaceWith(wrapper);
          
          // Close dropdown when clicking outside (mobile)
          document.addEventListener('click', (e) => {
            if (!mobileProfile.contains(e.target)) {
              mobileProfile.querySelector('div:last-child').classList.add('hidden');
            }
          });
        }
      }

    }

    // Intercept blog clicks in navbars while the blog page is still inactive.
    const inactiveBlogLinks = document.querySelectorAll(
      'nav a[href*="/blog.html"], nav a[href*="/blog.html"], #mobileMenu a[href*="/blog.html"], #mobileMenu a[href*="/blog.html"]'
    );

    inactiveBlogLinks.forEach(link => {
      link.addEventListener('click', (event) => {
        event.preventDefault();
        showNavToast('Blog is currently inactive. Please check back soon.');
      });
    });
}); 

// Add this to your profile page script
const urlParams = new URLSearchParams(window.location.search);
if (urlParams.get('verified') === 'true') {
    alert("🎉 Success! Your student status is verified. Your store now has boosted visibility.");
    // Clean up the URL so the alert doesn't keep popping up on refresh
    window.history.replaceState({}, document.title, window.location.pathname);
}

/**
 * Fetch all products from API - With WhatsApp Buy Now functionality
 */
// ── CATEGORY DATA ─────────────────────────────────
const CATEGORIES = [
    { name: "Electronics & Gadgets", slug: "electronics", image: "https://images.unsplash.com/photo-1620783770629-122b7f187703?w=200&h=200&fit=crop" },
    { name: "Fashion & Apparel", slug: "fashion", image: "https://images.unsplash.com/photo-1445205170230-053b83016050?w=200&h=200&fit=crop" },
    { name: "Health & Beauty", slug: "health_beauty", image: "https://images.unsplash.com/photo-1596462502278-27bfdc403348?w=200&h=200&fit=crop" },
    { name: "Home & Living", slug: "home_living", image: "https://images.unsplash.com/photo-1484101403633-562f891dc89a?w=200&h=200&fit=crop" },
    { name: "Food & Groceries", slug: "food", image: "https://images.unsplash.com/photo-1542838132-92c53300491e?w=200&h=200&fit=crop" },
    { name: "Appliances", slug: "appliances", image: "https://images.unsplash.com/photo-1556911220-e15b29be8c8f?w=200&h=200&fit=crop" },
    { name: "Books & Stationery", slug: "books", image: "https://images.unsplash.com/photo-1497633762265-9d179a990aa6?w=200&h=200&fit=crop" },
    { name: "Kids, Toys & Baby", slug: "kids_baby", image: "https://images.unsplash.com/photo-1566576912321-d58ddd7a6088?w=200&h=200&fit=crop" },
    { name: "Sports & Outdoors", slug: "sports_outdoors", image: "https://images.unsplash.com/photo-1517649763962-0c623066013b?w=200&h=200&fit=crop" },
    { name: "Automotive", slug: "automotive", image: "https://images.unsplash.com/photo-1503376780353-7e6692767b70?w=200&h=200&fit=crop" },
    { name: "Jewelry & Accessories", slug: "jewelry", image: "https://images.unsplash.com/photo-1515562141207-7a88fb7ce338?w=200&h=200&fit=crop" },
    { name: "Pet Supplies", slug: "pets", image: "https://images.unsplash.com/photo-1450778869180-41d0601e046e?w=200&h=200&fit=crop" },
    { name: "Tools & Industrial", slug: "tools", image: "https://plus.unsplash.com/premium_photo-1723478480754-436a04e21412?w=200&h=200&fit=crop" },
    { name: "Music, Art & Entertainment", slug: "music_art", image: "https://images.unsplash.com/photo-1511379938547-c1f69419868d?w=200&h=200&fit=crop" },
    { name: "Services & Digital Listings", slug: "digital", image: "https://images.unsplash.com/photo-1454165804606-c3d57bc86b40?w=200&h=200&fit=crop" }
];


function createOverlayCard(prod, options = {}) {
  if (!prod || typeof prod !== 'object') {
        console.warn('createOverlayCard: invalid product', prod);
        const empty = document.createElement('div');
        empty.style.display = 'none';
        return Promise.resolve(empty);
    }
    
    const { featured = false, compact = false } = options;
    const isFeatured = featured || Boolean(prod.featured);

    return (async () => {
        const card = document.createElement("div");
        card.className = "carousel-item snap-start";
        const aspectClass = compact ? "aspect-square" : "aspect-[3/4]";

        card.innerHTML = `
            <div class="overlay-card" onclick="window.location.href='./components/productDetail.html?id=${prod._id}'">
                <div class="overlay-card-image ${aspectClass}">
                    <img src="${prod.productImage || 'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?w=600&h=800&fit=crop'}" 
                         alt="${escapeHtml(prod.productName)}"
                         loading="lazy">
                    <div class="overlay-card-gradient"></div>
                    ${isFeatured ? `
                    <span class="overlay-card-badge">
                        <i data-feather="star" class="w-3 h-3"></i> Featured
                    </span>` : ''}
                    <div class="overlay-card-info">
                        <h3 class="overlay-card-name">${escapeHtml(prod.productName)}</h3>
                        <p class="overlay-card-price">₵${(prod.productPrice || 0).toFixed(2)}</p>
                    </div>
                </div>
            </div>
        `;

        return card;
    })();
}

// ── CATEGORY CARD ─────────────────────────────────
function createCategoryCard(category) {
    const card = document.createElement("div");
    card.className = "category-card snap-start";
    card.onclick = () => {
        window.location.href = `../homeScreens/allProducts.html?category=${category.slug}`;
    };
    
    card.innerHTML = `
        <div class="category-card-image">
            <img src="${category.image}" alt="${escapeHtml(category.name)}" loading="lazy">
        </div>
        <p class="category-card-name" title="${escapeHtml(category.name)}">${escapeHtml(category.name)}</p>
    `;
    
    return card;
}

// ── CAROUSEL NAVIGATION ───────────────────────────
function setupCarousel(carouselId, leftBtnId, rightBtnId) {
    const carousel = document.getElementById(carouselId);
    const leftBtn = document.getElementById(leftBtnId);
    const rightBtn = document.getElementById(rightBtnId);
    
    if (!carousel) return;
    
    const scrollAmount = 320;
    
    if (leftBtn) {
        leftBtn.onclick = () => {
            carousel.scrollBy({ left: -scrollAmount, behavior: 'smooth' });
        };
    }
    
    if (rightBtn) {
        rightBtn.onclick = () => {
            carousel.scrollBy({ left: scrollAmount, behavior: 'smooth' });
        };
    }
}

// ── FEATURED PRODUCTS ───────────────────────────
async function loadFeaturedProducts() {
    const carousel = document.getElementById('featuredCarousel');
  const section = document.getElementById('featuredProductsSection');
    if (!carousel) return;

  if (section) {
    section.classList.remove('hidden');
  }

    try {
        const res = await fetch("http://localhost:5000/api/products/featured");
        const data = await res.json();
        
        if (!data.success || !data.products?.length) {
      if (section) {
        section.classList.add('hidden');
      }
      carousel.innerHTML = '';
            return;
        }

        carousel.innerHTML = '';
        const promises = data.products.map((prod, i) => createOverlayCard(prod, { featured: true }));
        const cards = await Promise.all(promises);
        cards.forEach(card => carousel.appendChild(card));
        
        if (typeof feather !== 'undefined') feather.replace();
        setupCarousel('featuredCarousel', 'featuredArrowLeft', 'featuredArrowRight');

    } catch (err) {
        console.error("Featured products error:", err);
      if (section) {
        section.classList.add('hidden');
      }
      carousel.innerHTML = '';
    }
}

// ── SHOP BY CATEGORY ──────────────────────────────
function loadCategories() {
    const carousel = document.getElementById('categoryCarousel');
    if (!carousel) return;

    carousel.innerHTML = '';
    CATEGORIES.forEach(cat => {
        carousel.appendChild(createCategoryCard(cat));
    });
    
    setupCarousel('categoryCarousel', 'categoryArrowLeft', 'categoryArrowRight');
}

// ── RECENTLY VIEWED PRODUCTS ─────────────────────
async function loadRecentlyViewed() {
    const section = document.getElementById('recentlyViewedSection');
    const carousel = document.getElementById('recentCarousel');
    if (!section || !carousel) return;

    const user = localStorage.getItem("user");
    const viewed = JSON.parse(localStorage.getItem("recentlyViewed") || "[]");
    
    if (!user || !viewed.length) {
        section.classList.add('hidden');
        return;
    }

    section.classList.remove('hidden');
    carousel.innerHTML = '';

    const refreshedViewed = await Promise.all(
        viewed.slice(0, 8).map(async (prod) => {
            if (!prod?._id) return null;  // ← guard bad entries

            try {
                const res = await fetch(`http://localhost:5000/api/products/id/${encodeURIComponent(prod._id)}`);
                if (!res.ok) return null;  // ← return null on failure
                return await res.json();
            } catch (err) {
                return null;
            }
        })
    );

    // Filter out nulls before creating cards
    const validProducts = refreshedViewed.filter(prod => prod != null && prod._id);
    
    if (!validProducts.length) {
        section.classList.add('hidden');
        return;
    }

    const cardPromises = validProducts.map((prod) => createOverlayCard(prod));
    const cards = await Promise.all(cardPromises);
    
    cards.forEach(card => carousel.appendChild(card));
    if (typeof feather !== 'undefined') feather.replace();
    setupCarousel('recentCarousel', 'recentArrowLeft', 'recentArrowRight');
}

// ── MORE YOU MAY LIKE (seeded from most recent view) ─────
async function loadMoreYouMayLike() {
    const section = document.getElementById('moreYouMayLikeSection');
    const carousel = document.getElementById('likeCarousel');
    if (!section || !carousel) return;

    const viewed = JSON.parse(localStorage.getItem("recentlyViewed") || "[]");

    // State A: nothing viewed yet — no personalized section
    if (!viewed.length || !viewed[0]?._id) {
        section.classList.add('hidden');
        return;
    }

    try {
        const seedId = viewed[0]._id;
        const res = await fetch(`http://localhost:5000/api/products/${encodeURIComponent(seedId)}/recommendations?limit=8`);
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        const products = (data.products || []).filter(p => p._id !== seedId);
        products.forEach(p => shownRecIds.add(p._id));

        if (!products.length) {
            section.classList.add('hidden');
            return;
        }

        section.classList.remove('hidden');
        carousel.innerHTML = '';
        const cards = await Promise.all(products.map(prod => createOverlayCard(prod)));
        cards.forEach(card => carousel.appendChild(card));

        if (typeof feather !== 'undefined') feather.replace();
        setupCarousel('likeCarousel', 'likeArrowLeft', 'likeArrowRight');

    } catch (err) {
        console.error("More You May Like error:", err);
        section.classList.add('hidden');
    }
}

// IDs already shown in a recommendation row, so rows don't repeat each other
const shownRecIds = new Set();

async function renderRecSection(sectionId, carouselId, leftId, rightId, products, minCount = 1) {
    const section  = document.getElementById(sectionId);
    const carousel = document.getElementById(carouselId);
    if (!section || !carousel) return;

    if (products.length < minCount) {
        section.classList.add('hidden');
        return;
    }
    section.classList.remove('hidden');
    carousel.innerHTML = '';
    const cards = await Promise.all(products.map(p => createOverlayCard(p)));
    cards.forEach(card => carousel.appendChild(card));
    if (typeof feather !== 'undefined') feather.replace();
    setupCarousel(carouselId, leftId, rightId);
}

// ── TRENDING ─────────────────────────────────────────────
async function loadTrending() {
    try {
        const res = await fetch("http://localhost:5000/api/recommendations/trending?limit=8");
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        // Need at least 4 so the row doesn't look half empty
        await renderRecSection('trendingSection', 'trendCarousel', 'trendArrowLeft', 'trendArrowRight', data.products || [], 4);
    } catch (err) {
        console.error("Trending error:", err);
        document.getElementById('trendingSection')?.classList.add('hidden');
    }
}

// ── NEW RELEASES ─────────────────────────────────────────
async function loadNewReleases() {
    try {
        const res = await fetch("http://localhost:5000/api/products/new-releases?limit=8");
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        await renderRecSection('newReleasesSection', 'newCarousel', 'newArrowLeft', 'newArrowRight', data.products || [], 4);
    } catch (err) {
        console.error("New releases error:", err);
        document.getElementById('newReleasesSection')?.classList.add('hidden');
    }
}

// ── YOU MIGHT ALSO NEED ──────────────────────────────────
async function loadYouMightNeed() {
    const viewed = JSON.parse(localStorage.getItem("recentlyViewed") || "[]");
    if (!viewed.length || !viewed[0]?._id) {
        document.getElementById('youMightNeedSection')?.classList.add('hidden');
        return;
    }
    try {
        const res = await fetch(`http://localhost:5000/api/products/${encodeURIComponent(viewed[0]._id)}/complementary?limit=8`);
        if (!res.ok) throw new Error('Failed');
        const data = await res.json();
        const products = (data.products || []).filter(p => !shownRecIds.has(p._id));
        await renderRecSection('youMightNeedSection', 'needCarousel', 'needArrowLeft', 'needArrowRight', products, 2);
    } catch (err) {
        console.error("You Might Need error:", err);
        document.getElementById('youMightNeedSection')?.classList.add('hidden');
    }
}

// Track product views
function trackProductView(product) {
    let viewed = JSON.parse(localStorage.getItem("recentlyViewed") || "[]");
    // Remove if already exists
    viewed = viewed.filter(p => p._id !== product._id);
    // Add to front
    viewed.unshift(product);
    // Keep max 12
    viewed = viewed.slice(0, 12);
    localStorage.setItem("recentlyViewed", JSON.stringify(viewed));
}

// ── ALL PRODUCTS (compact grid) ───────────────────
async function loadAllProducts() {
    const container = document.getElementById('allProductsScroll');
    if (!container) return;

    try {
        const res = await fetch("http://localhost:5000/api/products/all?limit=16");
        if (!res.ok) throw new Error("Failed to fetch");
        const products = await res.json();

        if (!products.length) {
            container.innerHTML = '<div class="col-span-full text-center py-12 text-gray-400">No products available</div>';
            return;
        }

        container.innerHTML = '';
        const cards = await Promise.all(products.slice(0, 16).map(prod => createOverlayCard(prod)));
        cards.forEach(card => {
            card.className = 'min-w-0';   // drop the carousel sizing, let the grid decide the width
            container.appendChild(card);
        });

        if (typeof feather !== 'undefined') feather.replace();

    } catch (err) {
        console.error("All products error:", err);
        container.innerHTML = '<div class="col-span-full text-center py-12 text-gray-400">Unable to load products</div>';
    }
}

// ── INIT ──────────────────────────────────────────
document.addEventListener('DOMContentLoaded', async () => {
    const isHomepage = window.location.pathname === '/' ||
                       window.location.pathname.endsWith('index.html');

    loadCategories();

    if (isHomepage) {
        loadFeaturedProducts();
    }
    
    // Only load "all products" section if the container exists
    const allProductsContainer = document.getElementById('allProductsScroll');
    if (allProductsContainer) {
        loadAllProducts();
    }
    
    // Account navigation should not wait for recommendation requests.
    const mobileAccountReady = updateMobileDashboardLink();
    loadRecentlyViewed();
    loadTrending();
    loadNewReleases();
    await loadMoreYouMayLike();   // must finish first so shownRecIds is filled
    await loadYouMightNeed();
    await mobileAccountReady;
});

// ── WHATSAPP & UTILITIES (keep existing) ──────────
async function getWhatsAppLink(product, sellerData) {
    let whatsappLink = '#';
    const sellerId = product.sellerId || product.storeId?._id || product.storeId;
    if (!sellerId) return whatsappLink;
    
    try {
        let sellerRes = await fetch(`http://localhost:5000/api/stores/storeID/${encodeURIComponent(sellerId)}`);
        if (!sellerRes.ok) {
            sellerRes = await fetch(`http://localhost:5000/api/stores/${encodeURIComponent(sellerId)}`);
        }
        if (!sellerRes.ok) throw new Error();
        
        const sellerData = await sellerRes.json();
        if (!sellerData?.sellerNumber) return whatsappLink;
        
        const cleanNumber = sellerData.sellerNumber.replace(/\D/g, '');
        const message = `Hello,\nI am interested in your listing, ${product.productName}${product.productPrice ? ` (₵${product.productPrice?.toFixed(2) || '0.00'})` : ''}.\nKindly share more details about availability, pricing, and any delivery or pickup options.\n\nThank you.`;
        whatsappLink = `https://api.whatsapp.com/send?phone=233${cleanNumber}&text=${encodeURIComponent(message)}`;
    } catch (err) {
        console.error("WhatsApp link error:", err);
    }
        // Fire click tracking before returning the link
    if (product._id && sellerData) {
        UniTracker.whatsappClick(
            product.sellerId || product.storeId?._id || product.storeId,
            product._id,
            sellerData.owner
        );
    }
    return whatsappLink;
}

function escapeHtml(str) {
    if (!str) return '';
    return String(str)
        .replace(/&/g, '&amp;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
}

function showNavToast(message) {
  const existingToast = document.querySelector('.nav-toast');
  if (existingToast) existingToast.remove();

  const toast = document.createElement('div');
  toast.className = 'nav-toast fixed top-6 right-6 z-50 max-w-sm rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800 shadow-lg';
  toast.textContent = message;
  document.body.appendChild(toast);

  setTimeout(() => {
    toast.classList.add('opacity-0', 'transition-opacity', 'duration-300');
    setTimeout(() => toast.remove(), 300);
  }, 3500);
}

/**
 * Updates the mobile menu dashboard/store link based on user status
 * - Not logged in: "Start Selling" → goes to login
 * - Logged in, no store: "Create Store" → goes to createStore.html
 * - Logged in, has store: "Dashboard" → goes to dashboard.html
 */
async function updateMobileDashboardLink() {
    const link = document.getElementById('mobileDashboardLink');
    const icon = document.getElementById('mobileDashboardIcon');
    const text = document.getElementById('mobileDashboardText');

    if (!link || !icon || !text) return;

    function setLink(href, label, name, legacyIcon) {
        link.href = href;
        text.textContent = label;
        const updated = window.uvPublicNavigation?.setDashboardIcon(icon, name);
        if (!updated) {
            icon.className = legacyIcon;
        }
    }

    let user = null;
    try {
        const userData = localStorage.getItem("user");
        user = userData ? JSON.parse(userData) : null;
    } catch (err) {
        console.error("Failed to parse user from localStorage:", err);
    }

    // CASE 1: Not logged in — preserve the existing Start Selling action.
    if (!user || !user.id) {
        const returnTo = location.pathname + location.search + location.hash;
        setLink(
            '/components/login.html?returnTo=' + encodeURIComponent(returnTo),
            'Start Selling',
            'create',
            'fas fa-store-alt text-gray-500 group-hover:text-gray-700 text-sm'
        );
        return;
    }

    // CASE 2: Logged in — use the existing store ownership endpoint.
    try {
        const res = await fetch(`http://localhost:5000/api/stores/${encodeURIComponent(user.id)}/exists`);
        const result = await res.json();

        if (result.hasStore) {
            setLink('/components/dashboard.html', 'Dashboard', 'dashboard',
                'fas fa-chart-pie text-gray-500 group-hover:text-gray-700 text-sm');
        } else {
            setLink('/components/createStore.html', 'Create Your Store', 'create',
                'fas fa-plus-circle text-gray-500 group-hover:text-gray-700 text-sm');
        }
    } catch (err) {
        console.error("Failed to check store existence:", err);
        setLink('/components/createStore.html', 'Create Store', 'create',
            'fas fa-plus-circle text-gray-500 group-hover:text-gray-700 text-sm');
    }
}
