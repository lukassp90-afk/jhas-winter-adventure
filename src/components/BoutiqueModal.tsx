import React, { useMemo, useState } from 'react';
import { Check, Gift, RotateCcw, RotateCw, ShoppingBag, Sparkles, X } from 'lucide-react';
import { soundEngine } from '../audio/SoundEngine';
import {
  CAFE_MENU,
  SHOP_GREETINGS,
  SKI_BOOTS,
  SKI_GLOVES,
  SKI_GOGGLES,
  SKI_HELMETS,
  SKI_JACKETS,
  SKI_MODELS,
  SKI_PANTS,
} from '../data/catalog';
import type { CafeItem, CatalogItemBase, ShopId, SkiGearSelection } from '../types/game';

interface BoutiqueModalProps {
  shopId: ShopId;
  simoleons: number;
  gear: SkiGearSelection;
  ownedIds: Set<string>;
  onPreviewGear: (previewGear: SkiGearSelection) => void;
  onBuyOrRentItem: (
    slot: keyof SkiGearSelection,
    item: CatalogItemBase,
    mode: 'buy' | 'rent'
  ) => void;
  onOrderCafe: (drink: CafeItem) => void;
  onClaimGiftTopUp: () => void;
  onRotate: (deltaRad: number) => void;
  onClose: () => void;
}

export const BoutiqueModal: React.FC<BoutiqueModalProps> = ({
  shopId,
  simoleons,
  gear,
  ownedIds,
  onPreviewGear,
  onBuyOrRentItem,
  onOrderCafe,
  onClaimGiftTopUp,
  onRotate,
  onClose,
}) => {
  const defaultTab =
    shopId === 'alpine-couture'
      ? 'jackets'
      : shopId === 'peak-optics'
        ? 'helmets'
        : shopId === 'glacier-lab'
          ? 'skis'
          : 'drinks';

  const [tab, setTab] = useState<string>(defaultTab);
  const [previewOverrides, setPreviewOverrides] = useState<Partial<SkiGearSelection>>({});

  const greeting = useMemo(() => {
    const lines = SHOP_GREETINGS[shopId] ?? ['Sul sul, Jhas!'];
    return lines[Math.floor(Math.random() * lines.length)];
  }, [shopId]);

  const shopMeta: Record<ShopId, { title: string; subtitle: string }> = {
    'alpine-couture': {
      title: 'Alpine Couture',
      subtitle: 'BOGNER FIRE+ICE · SPYDER · SCHÖFFEL',
    },
    'peak-optics': {
      title: 'Peak Optics & Safety',
      subtitle: 'SMITH · OAKLEY · POC · UVEX · BOGNER',
    },
    'glacier-lab': {
      title: 'Glacier Ski & Boot Lab',
      subtitle: 'ATOMIC · ROSSIGNOL · SALOMON · HEAD · NORDICA · VÖLKL',
    },
    cafe: {
      title: 'Chalet Cocoa & Spritz',
      subtitle: 'Cozy Alpine Drinks · Restore Warmth & Mood',
    },
  };

  const tabs: { id: string; label: string }[] =
    shopId === 'alpine-couture'
      ? [
          { id: 'jackets', label: '🧥 Ski Jackets' },
          { id: 'pants', label: '🎿 Ski Pants' },
          { id: 'gloves', label: '🧤 Gloves' },
        ]
      : shopId === 'peak-optics'
        ? [
            { id: 'helmets', label: '⛑️ Helmets' },
            { id: 'goggles', label: '🥽 Goggles' },
          ]
        : shopId === 'glacier-lab'
          ? [
              { id: 'skis', label: '⛷️ Skis (Buy/Rent)' },
              { id: 'boots', label: '🥾 Ski Boots (Buy/Rent)' },
            ]
          : [{ id: 'drinks', label: '☕ Cozy Menu' }];

  const getActiveCatalog = (): { slot: keyof SkiGearSelection; items: CatalogItemBase[] } => {
    if (tab === 'jackets') return { slot: 'jacketId', items: SKI_JACKETS };
    if (tab === 'pants') return { slot: 'pantsId', items: SKI_PANTS };
    if (tab === 'gloves') return { slot: 'glovesId', items: SKI_GLOVES };
    if (tab === 'helmets') return { slot: 'helmetId', items: SKI_HELMETS };
    if (tab === 'goggles') return { slot: 'gogglesId', items: SKI_GOGGLES };
    if (tab === 'skis') return { slot: 'skisId', items: SKI_MODELS };
    return { slot: 'bootsId', items: SKI_BOOTS };
  };

  const handleTryOn = (slot: keyof SkiGearSelection, item: CatalogItemBase) => {
    soundEngine.playClick();
    const nextOverrides = { ...previewOverrides, [slot]: item.id };
    setPreviewOverrides(nextOverrides);
    onPreviewGear({ ...gear, ...nextOverrides });
  };

  const renderBrandCatalog = () => {
    const { slot, items } = getActiveCatalog();
    const isRentalShop = shopId === 'glacier-lab';

    return items.map((item) => {
      const equipped = gear[slot] === item.id;
      const owned = ownedIds.has(item.id);
      const isPreview = previewOverrides[slot] === item.id;
      const canBuy = owned || simoleons >= item.price;
      const canRent = owned || (item.rentPrice !== undefined && simoleons >= item.rentPrice);

      return (
        <div
          key={item.id}
          className={`brand-card ${equipped ? 'equipped' : isPreview ? 'previewing' : ''}`}
        >
          <div className="brand-card-top">
            <div>
              <span className="brand-tag">{item.brand}</span>
              <h4 className="brand-model">{item.model}</h4>
              <div className="brand-color">
                {item.colorName} · <em>{item.collection}</em>
              </div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div className="swatch-row" style={{ justifyContent: 'flex-end' }}>
                <span className="swatch-dot" style={{ background: item.primaryColor }} />
                <span className="swatch-dot" style={{ background: item.secondaryColor }} />
              </div>
              <div className="price-mono">§{item.price}</div>
              {item.rentPrice && (
                <div style={{ fontSize: '0.7rem', color: 'var(--ink-secondary)' }}>
                  Rent §{item.rentPrice}
                </div>
              )}
            </div>
          </div>

          <div className="brand-specs">{item.specs}</div>

          {item.stats && (
            <div className="stat-bars">
              <span>Speed {'★'.repeat(item.stats.speed)}</span>
              <span>Carve {'★'.repeat(item.stats.carve)}</span>
              <span>Comfort {'★'.repeat(item.stats.comfort)}</span>
            </div>
          )}

          <div className="brand-actions">
            <button
              type="button"
              className="btn-mini btn-mini-try"
              onClick={() => handleTryOn(slot, item)}
            >
              <Sparkles size={13} />
              Try On
            </button>

            {equipped ? (
              <span className="btn-mini btn-mini-owned">
                <Check size={14} /> Wearing
              </span>
            ) : owned ? (
              <button
                type="button"
                className="btn-mini btn-mini-buy"
                onClick={() => onBuyOrRentItem(slot, item, 'buy')}
              >
                Wear (Owned)
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="btn-mini btn-mini-buy"
                  disabled={!canBuy}
                  style={{ opacity: canBuy ? 1 : 0.45 }}
                  onClick={() => onBuyOrRentItem(slot, item, 'buy')}
                >
                  <ShoppingBag size={13} />
                  Buy §{item.price}
                </button>
                {isRentalShop && item.rentPrice !== undefined && (
                  <button
                    type="button"
                    className="btn-mini btn-mini-rent"
                    disabled={!canRent}
                    style={{ opacity: canRent ? 1 : 0.45 }}
                    onClick={() => onBuyOrRentItem(slot, item, 'rent')}
                  >
                    Rent §{item.rentPrice}
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      );
    });
  };

  return (
    <>
      <div className="studio-rotate-bar">
        <button
          type="button"
          className="icon-pill dark-glass"
          onClick={() => onRotate(-0.65)}
          aria-label="Spin left"
        >
          <RotateCcw size={15} />
        </button>
        <button
          type="button"
          className="icon-pill dark-glass"
          onClick={() => onRotate(0.65)}
          aria-label="Spin right"
        >
          <RotateCw size={15} />
        </button>
      </div>

      <div className="studio-layout">
        <aside className="studio-drawer frost-panel" aria-label={shopMeta[shopId].title}>
          <div className="drawer-header">
            <div>
              <h2 className="drawer-title">{shopMeta[shopId].title}</h2>
              <p className="drawer-subtitle">{shopMeta[shopId].subtitle}</p>
            </div>
            <button
              id="btn-close-shop"
              type="button"
              className="btn-secondary"
              style={{ padding: '6px 10px', minHeight: 36 }}
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
              aria-label="Leave shop"
            >
              <X size={17} />
            </button>
          </div>

          <div
            style={{
              padding: '8px 16px',
              background: 'rgba(19, 60, 47, 0.06)',
              fontSize: '0.78rem',
              color: 'var(--alpine-pine)',
              fontWeight: 600,
              borderBottom: '1px solid var(--border-soft)',
            }}
          >
            💬 &ldquo;{greeting}&rdquo;
          </div>

          <div className="drawer-tabs">
            {tabs.map((t) => (
              <button
                key={t.id}
                type="button"
                className={`tab-pill ${tab === t.id ? 'active' : ''}`}
                onClick={() => {
                  soundEngine.playClick();
                  setTab(t.id);
                }}
              >
                {t.label}
              </button>
            ))}
          </div>

          <div className="drawer-body">
            {shopId === 'cafe'
              ? CAFE_MENU.map((drink) => (
                  <div key={drink.id} className="brand-card">
                    <div className="brand-card-top">
                      <div>
                        <h4 className="brand-model">
                          {drink.emoji} {drink.name}
                        </h4>
                        <div className="brand-color">{drink.subtitle}</div>
                      </div>
                      <div className="price-mono">§{drink.price}</div>
                    </div>
                    <div className="stat-bars">
                      <span>🔥 +{drink.warmthGain} Warmth</span>
                      <span>💚 +{drink.moodGain} Mood</span>
                    </div>
                    <div className="brand-actions">
                      <button
                        type="button"
                        className="btn-mini btn-mini-buy"
                        disabled={simoleons < drink.price}
                        onClick={() => onOrderCafe(drink)}
                      >
                        Order & Sip §{drink.price}
                      </button>
                    </div>
                  </div>
                ))
              : renderBrandCatalog()}
          </div>

          <div className="drawer-footer">
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span className="simoleons-pill">§{simoleons.toLocaleString()}</span>
              {simoleons < 650 && (
                <button
                  type="button"
                  className="btn-mini btn-mini-rent"
                  onClick={onClaimGiftTopUp}
                  title="Christmas Gift Card Bonus!"
                >
                  <Gift size={13} /> +§1,000 Gift
                </button>
              )}
            </div>
            <button
              id="btn-shop-done"
              type="button"
              className="btn-primary"
              style={{ padding: '9px 18px', fontSize: '0.86rem' }}
              onClick={() => {
                soundEngine.playClick();
                onClose();
              }}
            >
              Back to Village
            </button>
          </div>
        </aside>
      </div>
    </>
  );
};
