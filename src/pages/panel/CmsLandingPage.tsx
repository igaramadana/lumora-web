import { useEffect, useState, type FormEvent } from 'react';
import { Plus, RotateCcw, Save, Trash2 } from 'lucide-react';
import { PanelLayout } from '../../components/layout/PanelLayout';
import { GlassButton, LiquidButton, SpecularCard } from '../../components/ui/Primitives';
import { apiRequest } from '../../lib/api';
import { useToastStore } from '../../stores/useToastStore';
import { cn } from '../../lib/cn';
import type { LandingCmsData } from '../../types/lumora';

type CmsTab = 'hero' | 'features' | 'workflow' | 'payment' | 'footer';

export function CmsLandingPage() {
  const pushToast = useToastStore((s) => s.push);
  const [cms, setCms] = useState<LandingCmsData | null>(null);
  const [tab, setTab] = useState<CmsTab>('hero');
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void (async () => {
      try {
        const res = await apiRequest<{ cms: LandingCmsData }>('/api/cms/landing');
        setCms(res.cms);
      } catch (err) {
        pushToast({ tone: 'error', title: 'Failed to load CMS', description: (err as Error).message });
      } finally {
        setLoading(false);
      }
    })();
  }, [pushToast]);

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!cms) return;
    setSaving(true);
    try {
      await apiRequest('/api/cms/landing', {
        method: 'PUT',
        body: JSON.stringify(cms),
      });
      pushToast({
        tone: 'success',
        title: 'Landing Page content published',
        description: 'Changes are now live across the public Lumora website.',
      });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to save CMS', description: (err as Error).message });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async () => {
    if (!window.confirm('Restore all Landing Page CMS fields to default Lumora English copy?')) return;
    try {
      const res = await apiRequest<{ cms: LandingCmsData }>('/api/cms/landing/reset', {
        method: 'POST',
      });
      setCms(res.cms);
      pushToast({ tone: 'info', title: 'CMS restored to default copy' });
    } catch (err) {
      pushToast({ tone: 'error', title: 'Failed to reset CMS', description: (err as Error).message });
    }
  };

  if (loading || !cms) {
    return (
      <PanelLayout title="Landing Page CMS" subtitle="Loading content from MySQL...">
        <div
          role="status"
          aria-label="Loading CMS content"
          className="h-64 animate-pulse motion-reduce:animate-none rounded-2xl bg-[#141414]"
        />
      </PanelLayout>
    );
  }

  const inputCls =
    'mt-1.5 w-full rounded-xl border border-white/12 bg-[#0B0B0F] px-3.5 py-2.5 text-sm text-white placeholder:text-white/35 focus:border-violet-400/60 focus:outline-none';

  return (
    <PanelLayout
      title="Landing Page & Payment CMS"
      subtitle="Edit public website sections, announcements, and manual transfer details live without touching code."
      actions={
        <>
          <GlassButton type="button" onClick={handleReset} className="px-3.5 py-2 text-xs">
            <RotateCcw className="h-3.5 w-3.5" />
            Reset Defaults
          </GlassButton>
          <LiquidButton
            type="button"
            disabled={saving}
            onClick={(e) => void handleSave(e)}
            className="px-4 py-2 text-xs"
          >
            <Save className="h-3.5 w-3.5" />
            {saving ? 'Saving...' : 'Publish Changes'}
          </LiquidButton>
        </>
      }
    >
      <form onSubmit={handleSave} className="space-y-6">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: 'hero', label: 'Hero & Announcement' },
              { id: 'features', label: 'City Features & Highlights' },
              { id: 'workflow', label: 'How to Join Steps' },
              { id: 'payment', label: 'Donation Transfer Info' },
              { id: 'footer', label: 'Bottom CTA & Footer' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={cn(
                'cursor-pointer rounded-full border px-4 py-1.5 text-xs font-medium transition-colors',
                tab === item.id
                  ? 'border-violet-400/45 bg-violet-500/20 text-white'
                  : 'border-white/10 bg-[#141414] text-white/65 hover:text-white'
              )}
            >
              {item.label}
            </button>
          ))}
        </div>

        {tab === 'hero' ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <SpecularCard className="p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Announcement Banner</h2>
              <label className="flex items-center gap-2.5 text-sm text-white/80">
                <input
                  type="checkbox"
                  checked={cms.announcement.enabled}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      announcement: { ...cms.announcement, enabled: e.target.checked },
                    })
                  }
                  className="h-4 w-4 accent-violet-500"
                />
                Display announcement bar above navbar
              </label>
              <div>
                <label className="block text-xs text-white/70">Announcement Copy</label>
                <input
                  type="text"
                  value={cms.announcement.text}
                  onChange={(e) =>
                    setCms({ ...cms, announcement: { ...cms.announcement, text: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-white/70">Link Label</label>
                  <input
                    type="text"
                    value={cms.announcement.linkLabel}
                    onChange={(e) =>
                      setCms({
                        ...cms,
                        announcement: { ...cms.announcement, linkLabel: e.target.value },
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70">Link URL</label>
                  <input
                    type="text"
                    value={cms.announcement.linkUrl}
                    onChange={(e) =>
                      setCms({
                        ...cms,
                        announcement: { ...cms.announcement, linkUrl: e.target.value },
                      })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </SpecularCard>

            <SpecularCard className="p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Hero Section</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-white/70">Top Eyebrow Badge</label>
                  <input
                    type="text"
                    value={cms.hero.badge}
                    onChange={(e) => setCms({ ...cms, hero: { ...cms.hero, badge: e.target.value } })}
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70">Max Server Slots</label>
                  <input
                    type="number"
                    min={1}
                    max={2048}
                    value={cms.hero.maxSlots}
                    onChange={(e) =>
                      setCms({ ...cms, hero: { ...cms.hero, maxSlots: Number(e.target.value) } })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs text-white/70">Accent Headline (Lumora Violet)</label>
                <input
                  type="text"
                  value={cms.hero.headlineAccent}
                  onChange={(e) =>
                    setCms({ ...cms, hero: { ...cms.hero, headlineAccent: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Primary Headline Continuation</label>
                <input
                  type="text"
                  value={cms.hero.headlineRest}
                  onChange={(e) =>
                    setCms({ ...cms, hero: { ...cms.hero, headlineRest: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Hero Subtitle</label>
                <textarea
                  rows={3}
                  value={cms.hero.subtitle}
                  onChange={(e) =>
                    setCms({ ...cms, hero: { ...cms.hero, subtitle: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-white/70">Primary CTA Label</label>
                  <input
                    type="text"
                    value={cms.hero.primaryCtaLabel}
                    onChange={(e) =>
                      setCms({ ...cms, hero: { ...cms.hero, primaryCtaLabel: e.target.value } })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70">Connect / Cfx.re URL</label>
                  <input
                    type="text"
                    value={cms.hero.primaryCtaUrl}
                    onChange={(e) =>
                      setCms({ ...cms, hero: { ...cms.hero, primaryCtaUrl: e.target.value } })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-white/70">Secondary CTA Label</label>
                  <input
                    type="text"
                    value={cms.hero.secondaryCtaLabel}
                    onChange={(e) =>
                      setCms({ ...cms, hero: { ...cms.hero, secondaryCtaLabel: e.target.value } })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70">Secondary CTA Path / URL</label>
                  <input
                    type="text"
                    value={cms.hero.secondaryCtaUrl}
                    onChange={(e) =>
                      setCms({ ...cms, hero: { ...cms.hero, secondaryCtaUrl: e.target.value } })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </SpecularCard>
          </div>
        ) : null}

        {tab === 'features' ? (
          <div className="space-y-6">
            <SpecularCard className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">City Highlights Marquee</h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    Scrolling roleplay highlights displayed below the hero banner (careers, venues, arenas, nightlife).
                  </p>
                </div>
                <GlassButton
                  type="button"
                  className="px-3 py-1.5 text-xs"
                  onClick={() =>
                    setCms({
                      ...cms,
                      ecosystemItems: [
                        ...cms.ecosystemItems,
                        { label: 'New City Highlight', category: 'Lifestyle' },
                      ],
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Highlight
                </GlassButton>
              </div>

              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {cms.ecosystemItems.map((item, idx) => (
                  <div
                    key={`${idx}-${item.category}`}
                    className="rounded-xl border border-white/10 bg-[#0B0B0F] p-3.5 space-y-2.5"
                  >
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] text-violet-300">
                        Highlight #{idx + 1}
                      </span>
                      {cms.ecosystemItems.length > 1 ? (
                        <button
                          type="button"
                          onClick={() =>
                            setCms({
                              ...cms,
                              ecosystemItems: cms.ecosystemItems.filter((_, i) => i !== idx),
                            })
                          }
                          aria-label={`Delete highlight ${idx + 1}`}
                          className="cursor-pointer text-rose-300 hover:text-rose-200"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      ) : null}
                    </div>
                    <input
                      type="text"
                      value={item.label}
                      onChange={(e) => {
                        const next = [...cms.ecosystemItems];
                        next[idx] = { ...item, label: e.target.value };
                        setCms({ ...cms, ecosystemItems: next });
                      }}
                      placeholder="Highlight title"
                      aria-label={`Highlight ${idx + 1} title`}
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={item.category}
                      onChange={(e) => {
                        const next = [...cms.ecosystemItems];
                        next[idx] = { ...item, category: e.target.value };
                        setCms({ ...cms, ecosystemItems: next });
                      }}
                      placeholder="Category (e.g. Business)"
                      aria-label={`Highlight ${idx + 1} category`}
                      className={inputCls}
                    />
                  </div>
                ))}
              </div>
            </SpecularCard>

            <SpecularCard className="p-6 space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-semibold text-white">City Feature Cards</h2>
                  <p className="mt-0.5 text-xs text-white/55">
                    Showcase what makes Lumora Roleplay exciting for players.
                  </p>
                </div>
                <GlassButton
                  type="button"
                  className="px-3 py-1.5 text-xs"
                  onClick={() =>
                    setCms({
                      ...cms,
                      featuresSection: {
                        ...cms.featuresSection,
                        cards: [
                          ...cms.featuresSection.cards,
                          {
                            id: `feat-${Date.now()}`,
                            title: 'New City Feature',
                            description: 'Describe this roleplay activity or city experience.',
                            tag: 'City Life',
                            size: 'standard',
                          },
                        ],
                      },
                    })
                  }
                >
                  <Plus className="h-3.5 w-3.5" />
                  Add Card
                </GlassButton>
              </div>

            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs text-white/70">Section Heading</label>
                <input
                  type="text"
                  value={cms.featuresSection.title}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      featuresSection: { ...cms.featuresSection, title: e.target.value },
                    })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Section Subtitle</label>
                <input
                  type="text"
                  value={cms.featuresSection.subtitle}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      featuresSection: { ...cms.featuresSection, subtitle: e.target.value },
                    })
                  }
                  className={inputCls}
                />
              </div>
            </div>

            <div className="grid gap-4 md:grid-cols-2">
              {cms.featuresSection.cards.map((card, idx) => (
                <div
                  key={card.id}
                  className="rounded-xl border border-white/10 bg-[#0B0B0F] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs text-violet-300">Card #{idx + 1}</span>
                    {cms.featuresSection.cards.length > 1 ? (
                      <button
                        type="button"
                        onClick={() =>
                          setCms({
                            ...cms,
                            featuresSection: {
                              ...cms.featuresSection,
                              cards: cms.featuresSection.cards.filter((_, i) => i !== idx),
                            },
                          })
                        }
                        className="text-rose-300 hover:text-rose-200"
                        aria-label="Delete feature card"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    ) : null}
                  </div>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <input
                      type="text"
                      value={card.tag}
                      onChange={(e) => {
                        const next = [...cms.featuresSection.cards];
                        next[idx] = { ...card, tag: e.target.value };
                        setCms({
                          ...cms,
                          featuresSection: { ...cms.featuresSection, cards: next },
                        });
                      }}
                      placeholder="Tag"
                      aria-label={`Feature ${idx + 1} tag`}
                      className={inputCls}
                    />
                    <input
                      type="text"
                      value={card.title}
                      onChange={(e) => {
                        const next = [...cms.featuresSection.cards];
                        next[idx] = { ...card, title: e.target.value };
                        setCms({
                          ...cms,
                          featuresSection: { ...cms.featuresSection, cards: next },
                        });
                      }}
                      placeholder="Feature title"
                      aria-label={`Feature ${idx + 1} title`}
                      className={inputCls}
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={card.description}
                    onChange={(e) => {
                      const next = [...cms.featuresSection.cards];
                      next[idx] = { ...card, description: e.target.value };
                      setCms({
                        ...cms,
                        featuresSection: { ...cms.featuresSection, cards: next },
                      });
                    }}
                    aria-label={`Feature ${idx + 1} description`}
                    className={inputCls}
                  />
                </div>
              ))}
            </div>
          </SpecularCard>
          </div>
        ) : null}

        {tab === 'workflow' ? (
          <SpecularCard className="p-6 space-y-5">
            <h2 className="text-base font-semibold text-white">4-Step Onboarding Guide</h2>
            <div className="grid gap-4 md:grid-cols-2">
              <div>
                <label className="block text-xs text-white/70">Section Heading</label>
                <input
                  type="text"
                  value={cms.workflowSection.title}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      workflowSection: { ...cms.workflowSection, title: e.target.value },
                    })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Section Subtitle</label>
                <input
                  type="text"
                  value={cms.workflowSection.subtitle}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      workflowSection: { ...cms.workflowSection, subtitle: e.target.value },
                    })
                  }
                  className={inputCls}
                />
              </div>
            </div>
            <div className="grid gap-4 md:grid-cols-2">
              {cms.workflowSection.steps.map((step, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-white/10 bg-[#0B0B0F] p-4 space-y-3"
                >
                  <span className="font-mono text-xs text-violet-300">Step {step.number}</span>
                  <input
                    type="text"
                    value={step.title}
                    onChange={(e) => {
                      const next = [...cms.workflowSection.steps];
                      next[idx] = { ...step, title: e.target.value };
                      setCms({
                        ...cms,
                        workflowSection: { ...cms.workflowSection, steps: next },
                      });
                    }}
                    aria-label={`Step ${step.number} title`}
                    className={inputCls}
                  />
                  <textarea
                    rows={2}
                    value={step.description}
                    onChange={(e) => {
                      const next = [...cms.workflowSection.steps];
                      next[idx] = { ...step, description: e.target.value };
                      setCms({
                        ...cms,
                        workflowSection: { ...cms.workflowSection, steps: next },
                      });
                    }}
                    aria-label={`Step ${step.number} description`}
                    className={inputCls}
                  />
                </div>
              ))}
            </div>
          </SpecularCard>
        ) : null}

        {tab === 'payment' ? (
          <SpecularCard className="p-6 space-y-4 max-w-2xl">
            <h2 className="text-base font-semibold text-white">
              Manual Transfer Details for Vehicle Donations
            </h2>
            <p className="text-xs text-white/60">
              Shown directly on the public donation catalog and vehicle checkout modal.
            </p>
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-xs text-white/70">Bank / QRIS Channel Name</label>
                <input
                  type="text"
                  value={cms.donationPayment.bankName}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      donationPayment: { ...cms.donationPayment, bankName: e.target.value },
                    })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Account Number</label>
                <input
                  type="text"
                  value={cms.donationPayment.accountNumber}
                  onChange={(e) =>
                    setCms({
                      ...cms,
                      donationPayment: { ...cms.donationPayment, accountNumber: e.target.value },
                    })
                  }
                  className={inputCls}
                />
              </div>
            </div>
            <div>
              <label className="block text-xs text-white/70">Account Holder Name</label>
              <input
                type="text"
                value={cms.donationPayment.accountHolder}
                onChange={(e) =>
                  setCms({
                    ...cms,
                    donationPayment: { ...cms.donationPayment, accountHolder: e.target.value },
                  })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs text-white/70">Confirmation Instructions</label>
              <textarea
                rows={2}
                value={cms.donationPayment.qrisNote}
                onChange={(e) =>
                  setCms({
                    ...cms,
                    donationPayment: { ...cms.donationPayment, qrisNote: e.target.value },
                  })
                }
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs text-white/70">Delivery Note</label>
              <textarea
                rows={2}
                value={cms.donationPayment.deliveryNote}
                onChange={(e) =>
                  setCms({
                    ...cms,
                    donationPayment: { ...cms.donationPayment, deliveryNote: e.target.value },
                  })
                }
                className={inputCls}
              />
            </div>
          </SpecularCard>
        ) : null}

        {tab === 'footer' ? (
          <div className="grid gap-6 lg:grid-cols-2">
            <SpecularCard className="p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Bottom Horizon CTA</h2>
              <div>
                <label className="block text-xs text-white/70">Heading</label>
                <input
                  type="text"
                  value={cms.bottomCta.title}
                  onChange={(e) =>
                    setCms({ ...cms, bottomCta: { ...cms.bottomCta, title: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Subtitle</label>
                <textarea
                  rows={2}
                  value={cms.bottomCta.subtitle}
                  onChange={(e) =>
                    setCms({ ...cms, bottomCta: { ...cms.bottomCta, subtitle: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs text-white/70">Button Label</label>
                  <input
                    type="text"
                    value={cms.bottomCta.buttonLabel}
                    onChange={(e) =>
                      setCms({
                        ...cms,
                        bottomCta: { ...cms.bottomCta, buttonLabel: e.target.value },
                      })
                    }
                    className={inputCls}
                  />
                </div>
                <div>
                  <label className="block text-xs text-white/70">Button URL</label>
                  <input
                    type="text"
                    value={cms.bottomCta.buttonUrl}
                    onChange={(e) =>
                      setCms({
                        ...cms,
                        bottomCta: { ...cms.bottomCta, buttonUrl: e.target.value },
                      })
                    }
                    className={inputCls}
                  />
                </div>
              </div>
            </SpecularCard>

            <SpecularCard className="p-6 space-y-4">
              <h2 className="text-base font-semibold text-white">Footer & Community Links</h2>
              <div>
                <label className="block text-xs text-white/70">Footer Tagline</label>
                <input
                  type="text"
                  value={cms.footer.tagline}
                  onChange={(e) =>
                    setCms({ ...cms, footer: { ...cms.footer, tagline: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Discord Invite URL</label>
                <input
                  type="text"
                  value={cms.footer.discordUrl}
                  onChange={(e) =>
                    setCms({ ...cms, footer: { ...cms.footer, discordUrl: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">FiveM / Cfx.re URL</label>
                <input
                  type="text"
                  value={cms.footer.cfxUrl}
                  onChange={(e) =>
                    setCms({ ...cms, footer: { ...cms.footer, cfxUrl: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
              <div>
                <label className="block text-xs text-white/70">Instagram URL (Optional)</label>
                <input
                  type="text"
                  value={cms.footer.instagramUrl}
                  onChange={(e) =>
                    setCms({ ...cms, footer: { ...cms.footer, instagramUrl: e.target.value } })
                  }
                  className={inputCls}
                />
              </div>
            </SpecularCard>
          </div>
        ) : null}
      </form>
    </PanelLayout>
  );
}
