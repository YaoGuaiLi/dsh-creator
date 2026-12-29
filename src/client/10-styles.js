    // ---- stylesheet: DSH theme tokens everywhere; fixed colours only for the video stage ----
    const CSS = `
.dc-app{position:relative;display:flex;flex-direction:column;height:100%;width:100%;min-height:0;overflow:hidden;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:13px;line-height:1.5;-webkit-font-smoothing:antialiased}
.dc-app *{box-sizing:border-box}
.dc-app button,.dc-app input,.dc-app textarea,.dc-app select{font-family:inherit}
.dc-scroll{overflow:auto;scrollbar-width:thin;min-height:0}
.dc-row{display:flex;align-items:center;gap:8px;min-width:0}
.dc-col{display:flex;flex-direction:column;gap:8px;min-width:0}
.dc-wrap{flex-wrap:wrap}
.dc-grow{flex:1;min-width:0}
.dc-spacer{flex:1}
.dc-muted{color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-small{font-size:12px}
.dc-tiny{font-size:11px}
.dc-bold{font-weight:600}
.dc-ellipsis{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.dc-clamp2{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.dc-clamp3{display:-webkit-box;-webkit-line-clamp:3;-webkit-box-orient:vertical;overflow:hidden}
.dc-divider{width:1px;height:18px;margin:0 2px;flex:none;background:var(--dsw-alias-border-l1,rgba(128,128,128,.28))}
.dc-link-btn{border:none;background:none;padding:0;color:var(--dsw-alias-brand-primary,#247bbf);font-size:11.5px;cursor:pointer}
.dc-link-btn:hover{text-decoration:underline}
.dc-form-grid{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px 10px}
.dc-field{display:flex;flex-direction:column;gap:3px;min-width:0}
.dc-field-label{font-size:11px;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-card{background:var(--dsw-alias-bg-layer-1,#f6f7f9);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));border-radius:10px;padding:12px}
.dc-section{display:flex;flex-direction:column;gap:10px}
.dc-section-head{display:flex;align-items:center;justify-content:space-between;gap:10px;flex-wrap:wrap}
.dc-section-title{font-size:14px;font-weight:600}

.dc-btn{display:inline-flex;align-items:center;justify-content:center;gap:6px;height:30px;padding:0 12px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.26));background:var(--dsw-alias-bg-layer-1,#f6f7f9);color:var(--dsw-alias-label-primary,#1f2328);font-size:12.5px;line-height:1;white-space:nowrap;cursor:pointer;text-decoration:none;transition:background .14s,border-color .14s,color .14s,box-shadow .14s}
.dc-btn:hover{background:var(--dsw-alias-bg-layer-2,#eceef2)}
.dc-btn:disabled{opacity:.5;cursor:not-allowed}
.dc-btn:focus-visible,.dc-input:focus-visible,.dc-textarea:focus-visible,.dc-select:focus-visible,.dc-tab:focus-visible,.dc-seg button:focus-visible,.dc-menu-item:focus-visible,.dc-switch:focus-visible{outline:2px solid var(--dsw-alias-brand-primary,#247bbf);outline-offset:1px}
.dc-btn-primary{background:var(--dsw-alias-brand-primary,#247bbf);border-color:var(--dsw-alias-brand-primary,#247bbf);color:#fff}
.dc-btn-primary:hover{background:var(--dsw-alias-brand-primary,#247bbf);filter:brightness(1.08)}
.dc-btn-warn{background:var(--dsw-alias-state-warn-primary,#d97706);border-color:transparent;color:#fff}
.dc-btn-warn:hover{background:var(--dsw-alias-state-warn-primary,#d97706);filter:brightness(1.06)}
.dc-btn-danger{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-btn-ghost{background:transparent;border-color:transparent;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-btn-ghost:hover{background:color-mix(in srgb,currentColor 9%,transparent);color:var(--dsw-alias-label-primary,#1f2328)}
.dc-btn-active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 14%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 40%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}
.dc-btn-sm{height:25px;padding:0 8px;font-size:11.5px;border-radius:6px;gap:4px}
.dc-btn-lg{height:36px;padding:0 18px;font-size:13.5px;border-radius:9px}
.dc-btn-icon{width:30px;padding:0}
.dc-btn-icon.dc-btn-sm{width:25px}

.dc-input,.dc-select,.dc-textarea{width:100%;padding:6px 9px;border-radius:7px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.28));background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-size:12.5px;outline:none;transition:border-color .14s,box-shadow .14s}
.dc-input:focus,.dc-select:focus,.dc-textarea:focus{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-input-sm{height:25px;padding:0 7px;font-size:11.5px}
.dc-input-ghost{border-color:transparent;background:transparent;padding:3px 6px}
.dc-input-ghost:hover{border-color:var(--dsw-alias-border-l1,rgba(128,128,128,.25))}
.dc-textarea{resize:vertical;min-height:56px;line-height:1.55}
.dc-inline-input{display:inline-flex;align-items:center;gap:5px;height:27px;padding:0 3px 0 7px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.28));border-radius:7px;background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-secondary,#6e7781);min-width:0}
.dc-inline-input .dc-input{height:24px;padding:0;border:none;background:transparent;box-shadow:none}
.dc-inline-input .dc-input:focus{box-shadow:none}
.dc-range{accent-color:var(--dsw-alias-brand-primary,#247bbf);height:16px;min-width:60px}

.dc-seg{display:inline-flex;padding:2px;gap:2px;border-radius:8px;background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-seg button{display:inline-flex;align-items:center;gap:5px;height:26px;padding:0 11px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary,#6e7781);font-size:12px;cursor:pointer;white-space:nowrap;transition:background .14s,color .14s}
.dc-seg button:hover{color:var(--dsw-alias-label-primary,#1f2328)}
.dc-seg button.active{background:var(--dsw-alias-bg-base,#fff);color:var(--dsw-alias-label-primary,#1f2328);font-weight:600;box-shadow:0 1px 2px rgba(0,0,0,.12)}
.dc-seg-sm button{height:22px;padding:0 8px;font-size:11.5px}

.dc-tabs{display:flex;align-items:center;gap:2px;min-width:0}
.dc-tab{display:inline-flex;align-items:center;gap:6px;height:30px;padding:0 10px;border:none;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary,#6e7781);font-size:12.5px;cursor:pointer;white-space:nowrap;position:relative;transition:background .14s,color .14s}
.dc-tab:hover{background:color-mix(in srgb,currentColor 8%,transparent);color:var(--dsw-alias-label-primary,#1f2328)}
.dc-tab-active{color:var(--dsw-alias-label-primary,#1f2328);font-weight:600}
.dc-tab-active::after{content:"";position:absolute;left:8px;right:8px;bottom:-1px;height:2px;border-radius:2px;background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-tab-badge{min-width:16px;height:16px;padding:0 4px;border-radius:999px;font-size:10px;line-height:16px;text-align:center;background:color-mix(in srgb,currentColor 14%,transparent);color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-tab-badge-amber{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 20%,transparent);color:var(--dsw-alias-state-warn-primary,#b45309)}
.dc-tab-badge-blue{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 18%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}

.dc-pill{display:inline-flex;align-items:center;gap:4px;height:18px;padding:0 7px;border-radius:999px;border:none;font-size:10.5px;line-height:1;white-space:nowrap;background:color-mix(in srgb,currentColor 10%,transparent);color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-pill-green{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 16%,transparent);color:var(--dsw-alias-state-success-primary,#059669)}
.dc-pill-amber{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 18%,transparent);color:var(--dsw-alias-state-warn-primary,#b45309)}
.dc-pill-red{background:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 16%,transparent);color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-pill-blue{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 15%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}

.dc-badges{display:inline-flex;align-items:center;gap:7px;padding:3px 6px;border-radius:7px;cursor:pointer}
.dc-badges:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-badge{display:inline-flex;align-items:center;gap:4px;font-size:10px;font-weight:600;letter-spacing:.02em;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-badge-dot{width:6px;height:6px;border-radius:50%;background:currentColor;opacity:.45}
.dc-badge-ok{color:var(--dsw-alias-state-success-primary,#059669)}
.dc-badge-missing{color:var(--dsw-alias-state-warn-primary,#b45309)}
.dc-badge-ok .dc-badge-dot,.dc-badge-missing .dc-badge-dot{opacity:1}

.dc-switch{width:32px;height:18px;flex:none;padding:0;border:none;border-radius:999px;background:color-mix(in srgb,currentColor 28%,transparent);position:relative;cursor:pointer;transition:background .15s}
.dc-switch[aria-checked="true"]{background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-switch::after{content:"";position:absolute;top:2px;left:2px;width:14px;height:14px;border-radius:50%;background:#fff;transition:left .15s}
.dc-switch[aria-checked="true"]::after{left:16px}
.dc-switch:disabled{opacity:.5;cursor:not-allowed}

.dc-bar{height:5px;border-radius:999px;background:color-mix(in srgb,currentColor 14%,transparent);overflow:hidden;position:relative}
.dc-bar>div{height:100%;border-radius:999px;background:var(--dsw-alias-brand-primary,#247bbf);transition:width .25s}
.dc-bar-indeterminate>div{width:35%;position:absolute;top:0;bottom:0;animation:dc-indeterminate 1.2s ease-in-out infinite}
@keyframes dc-indeterminate{0%{left:-35%}100%{left:100%}}
.dc-ring{color:var(--dsw-alias-state-success-primary,#10b981)}
.dc-spin{display:inline-block;flex:none;border:2px solid color-mix(in srgb,currentColor 25%,transparent);border-top-color:currentColor;border-radius:50%;animation:dc-spin .7s linear infinite}
@keyframes dc-spin{to{transform:rotate(360deg)}}
.dc-skeleton{display:flex;flex-direction:column;gap:8px}
.dc-skeleton-line{border-radius:6px;background:linear-gradient(90deg,color-mix(in srgb,currentColor 8%,transparent) 25%,color-mix(in srgb,currentColor 16%,transparent) 37%,color-mix(in srgb,currentColor 8%,transparent) 63%);background-size:400% 100%;animation:dc-shimmer 1.4s ease infinite}
@keyframes dc-shimmer{0%{background-position:100% 50%}100%{background-position:0 50%}}
.dc-empty{display:flex;flex-direction:column;align-items:center;gap:8px;padding:34px 16px}
.dc-empty-icon{width:44px;height:44px;border-radius:12px;display:flex;align-items:center;justify-content:center;background:color-mix(in srgb,currentColor 8%,transparent);color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-chip{display:inline-flex;align-items:center;gap:5px;max-width:100%;height:22px;padding:0 4px 0 8px;border-radius:999px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);color:var(--dsw-alias-brand-primary,#247bbf);font-size:11px}
.dc-chip-x{border:none;background:none;padding:0 3px;color:inherit;font-size:13px;line-height:1;cursor:pointer}
.dc-banner{display:flex;align-items:center;gap:8px;padding:8px 12px;border-radius:9px;font-size:12px}
.dc-banner-warn{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 14%,transparent);border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 35%,transparent)}
.dc-media-placeholder{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:6px;padding:10px;background:#0b0f17;color:#94a3b8;text-align:center}
.dc-kbd{font-family:ui-monospace,Menlo,Consolas,monospace;font-size:11px;padding:2px 6px;border-radius:5px;background:color-mix(in srgb,currentColor 10%,transparent);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.25))}

.dc-mask{position:absolute;inset:0;z-index:60;display:flex;align-items:center;justify-content:center;padding:20px;background:rgba(0,0,0,.46)}
.dc-modal{display:flex;flex-direction:column;max-height:92%;background:var(--dsw-alias-bg-base,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.3));border-radius:14px;box-shadow:0 22px 60px rgba(0,0,0,.28);overflow:hidden}
.dc-modal-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:14px 18px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-modal-body{padding:16px 18px;display:flex;flex-direction:column;gap:14px}
.dc-modal-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;padding:12px 18px;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-menu-wrap{position:relative;display:inline-flex}
.dc-menu{position:absolute;top:100%;margin-top:4px;min-width:176px;padding:4px;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.32));border-radius:10px;box-shadow:0 12px 30px rgba(0,0,0,.18);z-index:40}
.dc-menu-right{right:0}
.dc-menu-left{left:0}
.dc-menu-item{display:flex;align-items:center;gap:8px;width:100%;padding:6px 9px;border:none;border-radius:7px;background:transparent;color:inherit;font-size:12.5px;cursor:pointer;text-align:left}
.dc-menu-item:hover{background:color-mix(in srgb,currentColor 9%,transparent)}
.dc-menu-item:disabled{opacity:.5;cursor:not-allowed}
.dc-menu-danger{color:var(--dsw-alias-state-error-primary,#dc2626)}
.dc-menu-divider{height:1px;margin:4px 2px;background:var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-toasts{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:80;display:flex;flex-direction:column;align-items:center;gap:6px;pointer-events:none}
.dc-toast{display:flex;align-items:center;gap:7px;max-width:min(560px,84%);padding:8px 13px;border-radius:9px;font-size:12.5px;color:#fff;background:rgba(30,41,59,.95);box-shadow:0 10px 28px rgba(0,0,0,.26)}
.dc-toast-error{background:rgba(185,28,28,.96)}
.dc-toast-success{background:rgba(5,150,105,.96)}

.dc-home{position:relative;display:flex;flex-direction:column;height:100%}
.dc-hero{position:relative;padding:40px 32px 26px;background:radial-gradient(1100px 420px at 50% -140px,color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 18%,transparent),transparent 70%)}
.dc-hero-inner{max-width:960px;margin:0 auto;display:flex;flex-direction:column;gap:10px}
.dc-hero-title{font-size:26px;font-weight:700;letter-spacing:-.01em;text-align:center}
.dc-hero-sub{max-width:720px;margin:0 auto 8px;font-size:13.5px;text-align:center;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-composer{display:flex;flex-direction:column;gap:10px;padding:14px;border-radius:14px;background:var(--dsw-alias-bg-base,#fff);border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.22));box-shadow:0 10px 34px rgba(0,0,0,.06)}
.dc-composer-goal{min-height:92px;font-size:14.5px;border-color:transparent;background:color-mix(in srgb,currentColor 4%,transparent)}
.dc-home-body{display:flex;flex-direction:column;gap:26px;width:100%;max-width:1120px;margin:0 auto;padding:6px 32px 64px}
.dc-home-corner{position:absolute;top:12px;right:16px;display:flex;gap:8px;z-index:2}
.dc-template-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(200px,1fr));gap:10px}
.dc-template-card{display:flex;flex-direction:column;gap:6px;padding:12px;border-radius:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));background:var(--dsw-alias-bg-layer-1,#f6f7f9);color:inherit;text-align:left;cursor:pointer;transition:border-color .15s,transform .15s,box-shadow .15s}
.dc-template-card:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 55%,transparent);transform:translateY(-1px);box-shadow:0 6px 18px rgba(0,0,0,.06)}
.dc-template-card.active{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-project-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:14px}
.dc-project-card{border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:12px;overflow:hidden;background:var(--dsw-alias-bg-base,#fff);transition:transform .15s,box-shadow .15s,border-color .15s}
.dc-project-card:hover{transform:translateY(-2px);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 45%,transparent);box-shadow:0 10px 26px rgba(0,0,0,.08)}
.dc-project-cover{position:relative;aspect-ratio:16/9;overflow:hidden;background:#0b0f17;cursor:pointer}
.dc-project-cover img,.dc-project-cover video{display:block;width:100%;height:100%;object-fit:cover}
.dc-project-cover-fallback{display:flex;align-items:center;justify-content:center;width:100%;height:100%;color:rgba(255,255,255,.72);background:linear-gradient(135deg,#1e293b,#334155)}
.dc-project-cover-badges{position:absolute;top:8px;left:8px;display:flex;gap:5px}
.dc-project-progress{position:absolute;left:0;right:0;bottom:0}
.dc-project-progress .dc-bar{height:4px;border-radius:0;background:rgba(255,255,255,.28)}
.dc-project-body{display:flex;flex-direction:column;gap:2px;padding:10px 12px 12px}

.dc-workspace{position:relative;display:flex;flex-direction:column;height:100%;min-height:0}
.dc-topbar{display:flex;align-items:center;gap:8px;height:50px;padding:0 12px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-ws-body{position:relative;display:flex;flex:1;min-height:0}
.dc-ws-main{display:flex;flex-direction:column;flex:1;min-width:0;min-height:0}
.dc-ws-rail{display:flex;flex-direction:column;width:372px;flex:none;min-height:0;border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));background:var(--dsw-alias-bg-base,#fff)}
.dc-ws-rail-drawer{position:absolute;top:0;right:0;bottom:0;z-index:20;box-shadow:-12px 0 32px rgba(0,0,0,.14)}
.dc-selection-pill{position:absolute;left:50%;bottom:18px;transform:translateX(-50%);z-index:30;display:flex;align-items:center;gap:8px;max-width:80%;padding:6px 8px 6px 12px;border-radius:999px;background:var(--dsw-alias-bg-overlay,#fff);border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));box-shadow:0 10px 28px rgba(0,0,0,.18)}

.dc-blueprint{display:flex;flex-direction:column;height:100%;min-height:0}
.dc-stage{display:flex;align-items:center;gap:10px;padding:7px 14px;flex:none;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-stage-open{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 9%,transparent);color:var(--dsw-alias-state-success-primary,#059669)}
.dc-stage-confirmed{background:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 9%,transparent);color:var(--dsw-alias-state-success-primary,#059669)}
.dc-stage-pending{background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 12%,transparent)}
.dc-bp-body{display:grid;grid-template-columns:minmax(230px,270px) minmax(0,1fr) minmax(280px,330px);flex:1;min-height:0}
.dc-bp-left,.dc-bp-center,.dc-bp-right{display:flex;flex-direction:column;gap:12px;padding:12px;min-height:0}
.dc-bp-left{border-right:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-bp-right{border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18))}
.dc-guide{display:flex;flex-direction:column;gap:8px}
.dc-guide-steps{display:flex;flex-direction:column;gap:2px}
.dc-guide-step{display:flex;align-items:center;gap:8px;padding:4px 6px;border:none;border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary,#1f2328);font-size:12px;text-align:left;cursor:pointer}
.dc-guide-step:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-guide-check{display:inline-flex;align-items:center;justify-content:center;width:14px;height:14px;flex:none;border-radius:50%;border:1.5px solid var(--dsw-alias-border-l2,rgba(128,128,128,.5));color:#fff}
.dc-guide-step.done{color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-guide-step.done .dc-guide-check{background:var(--dsw-alias-state-success-primary,#10b981);border-color:transparent}
.dc-episodes{display:flex;flex-direction:column;gap:8px}
.dc-episode-list{display:flex;flex-direction:column;gap:3px}
.dc-episode{display:flex;align-items:center;gap:8px;padding:6px 8px;border:1px solid transparent;border-radius:8px;cursor:pointer}
.dc-episode:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.dc-episode.active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 35%,transparent)}
.dc-episode-index{font-size:11px;font-weight:700;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-script-body{font-family:var(--dsh-font-family-code,var(--dsh-font-family-mono,ui-monospace,Menlo,Consolas,monospace));font-size:12.5px;line-height:1.7}
.dc-anchor-card{display:flex;gap:8px;padding:7px;border-radius:9px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.18));background:var(--dsw-alias-bg-base,#fff)}
.dc-anchor-thumb{width:54px;height:54px;flex:none;overflow:hidden;border-radius:7px;background:#0b0f17;cursor:pointer}
.dc-anchor-thumb img{display:block;width:100%;height:100%;object-fit:cover}
.dc-graph{display:flex;flex-direction:column;gap:8px}
.dc-graph-list{display:flex;flex-direction:column;gap:2px;max-height:260px;overflow:auto}
.dc-graph-node{display:flex;align-items:center;gap:8px;padding:4px 6px;border-radius:6px;cursor:pointer}
.dc-graph-node:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.dc-graph-dot{width:8px;height:8px;flex:none;border-radius:50%;background:var(--dsw-alias-state-idle-primary,#9aa1ab)}
.dc-graph-done .dc-graph-dot{background:var(--dsw-alias-state-success-primary,#10b981)}
.dc-graph-ready .dc-graph-dot{background:var(--dsw-alias-brand-primary,#247bbf);opacity:.6}
.dc-graph-running .dc-graph-dot{background:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 25%,transparent)}
.dc-graph-paused .dc-graph-dot{background:var(--dsw-alias-state-warn-primary,#f59e0b)}
.dc-graph-paused{color:var(--dsw-alias-label-secondary,#6e7781)}

.dc-shot-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px}
.dc-shot-card{overflow:hidden;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:11px;background:var(--dsw-alias-bg-base,#fff);cursor:pointer;transition:border-color .15s,box-shadow .15s,transform .15s}
.dc-shot-card:hover{transform:translateY(-1px);box-shadow:0 8px 22px rgba(0,0,0,.07)}
.dc-shot-card.selected{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-shot-thumb{position:relative;background:#0b0f17}
.dc-shot-index,.dc-shot-status{position:absolute;top:6px;padding:1px 6px;border-radius:6px;background:rgba(0,0,0,.62);color:#fff;font-size:10.5px}
.dc-shot-index{left:6px;font-size:11px;font-weight:600}
.dc-shot-status{right:6px}
.dc-shot-status-video{background:rgba(5,150,105,.92)}
.dc-shot-status-image{background:rgba(36,123,191,.92)}
.dc-shot-body{display:flex;flex-direction:column;gap:3px;padding:9px 10px 10px}
.dc-shot-sub{color:var(--dsw-alias-label-primary,#1f2328)}
.dc-shot-actions{display:flex;align-items:center;gap:5px;flex-wrap:wrap;margin-top:6px}
.dc-ref-chip{display:inline-flex;align-items:center;gap:4px;height:24px;padding:0 8px;border-radius:999px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.3));background:transparent;color:inherit;font-size:11.5px;cursor:pointer}
.dc-ref-chip.active{border-color:var(--dsw-alias-brand-primary,#247bbf);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 14%,transparent);color:var(--dsw-alias-brand-primary,#247bbf)}

.dc-workbench{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;padding:10px}
.dc-monitor{display:flex;flex-direction:column;gap:6px;flex:none}
.dc-preview-stage{position:relative;display:flex;align-items:center;justify-content:center;width:100%;max-height:36vh;aspect-ratio:16/9;margin:0 auto;overflow:hidden;border-radius:10px;background:#070b12}
.dc-stage-composite{display:flex;align-items:center;justify-content:center;width:100%;height:100%}
.dc-stage-video,.dc-stage-image{display:block;max-width:100%;max-height:100%;background:#000}
.dc-stage-placeholder{display:flex;flex-direction:column;align-items:center;gap:6px;padding:16px;color:#94a3b8;text-align:center}
.dc-stage-subtitle{position:absolute;left:8%;right:8%;bottom:7%;padding:0;background:transparent;color:#fff;font-size:clamp(12px,2.1vw,22px);font-weight:500;line-height:1.35;text-align:center;text-shadow:0 1px 2px rgba(0,0,0,.9),0 0 4px rgba(0,0,0,.7);pointer-events:none}
.dc-stage-overlay{position:absolute;left:8%;right:8%;font-weight:700;text-align:center;text-shadow:0 2px 5px rgba(0,0,0,.85);pointer-events:none}
.dc-transport{display:flex;align-items:center;gap:4px;padding:2px 4px}
.dc-timecode{margin-left:8px;font-family:ui-monospace,Menlo,Consolas,monospace;font-size:12px;font-variant-numeric:tabular-nums}

.dc-timeline{display:flex;flex-direction:column;gap:6px;flex:1 1 auto;min-height:170px}
.dc-tl-toolbar{display:flex;align-items:center;gap:6px;flex-wrap:wrap}
.dc-tl-scroll{position:relative;flex:1;min-height:0;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-layer-1,#f6f7f9)}
.dc-tl-inner{position:relative;min-width:100%;padding-bottom:6px}
.dc-tl-row{display:flex;align-items:stretch}
.dc-tl-label{position:sticky;left:0;z-index:3;display:flex;align-items:center;gap:5px;width:96px;flex:none;padding:0 8px;font-size:11px;color:var(--dsw-alias-label-secondary,#6e7781);background:var(--dsw-alias-bg-layer-1,#f6f7f9)}
.dc-tl-ruler{position:relative;height:24px;cursor:pointer;user-select:none}
.dc-tl-tick{position:absolute;top:0;bottom:0;padding-left:3px;border-left:1px solid color-mix(in srgb,currentColor 14%,transparent);font-size:10px;line-height:22px;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-tl-tick.major{border-left-color:color-mix(in srgb,currentColor 30%,transparent)}
.dc-tl-lane{position:relative;height:40px;margin:3px 0;border-radius:7px;background:color-mix(in srgb,currentColor 5%,transparent)}
.dc-tl-playhead{position:absolute;top:0;bottom:0;z-index:4;width:2px;margin-left:-1px;background:#ef4444;pointer-events:none}
.dc-tl-ruler .dc-tl-playhead::before{content:"";position:absolute;top:0;left:-5px;border:6px solid transparent;border-top-color:#ef4444}
.dc-tl-drop{position:absolute;top:-2px;bottom:-2px;z-index:5;width:3px;margin-left:-1px;border-radius:2px;background:var(--dsw-alias-brand-primary,#247bbf)}
.dc-tl-empty{padding:8px 12px;font-size:12px;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-clip{position:absolute;top:4px;display:flex;align-items:center;height:32px;padding:0 9px;overflow:hidden;border:1.5px solid transparent;border-radius:6px;background-color:#247bbf;background-repeat:repeat-x;background-size:auto 100%;box-shadow:0 1px 2px rgba(0,0,0,.18);color:#fff;font-size:11px;cursor:grab;user-select:none}
.dc-clip::before{content:"";position:absolute;inset:0;background:linear-gradient(180deg,rgba(0,0,0,.05),rgba(0,0,0,.4));pointer-events:none}
.dc-clip-video{background-color:#247bbf}
.dc-clip-subtitles{background-color:#059669}
.dc-clip-overlays{background-color:#7c3aed}
.dc-clip-audio{background-color:#d97706}
.dc-clip.selected{border-color:#fbbf24;box-shadow:0 0 0 2px rgba(251,191,36,.35)}
.dc-clip.dragging{opacity:.85;cursor:grabbing;z-index:6}
.dc-clip-label{position:relative;z-index:1;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;text-shadow:0 1px 2px rgba(0,0,0,.6)}
.dc-clip-handle{position:absolute;top:0;bottom:0;z-index:2;width:8px;background:transparent}
.dc-clip-handle-l{left:0}
.dc-clip-handle-r{right:0}
.dc-clip:hover .dc-clip-handle,.dc-clip.selected .dc-clip-handle{background:rgba(255,255,255,.35)}
.dc-clip-fade{position:absolute;left:0;top:0;bottom:0;width:14px;background:linear-gradient(90deg,rgba(255,255,255,.55),transparent);pointer-events:none}
.dc-inspector{display:flex;flex-direction:column;gap:8px;flex:none;max-height:230px;padding:10px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-layer-1,#f6f7f9)}
.dc-inspector-head{display:flex;align-items:center;gap:6px}

.dc-assets{display:flex;height:100%;min-height:0}
.dc-assets-main{flex:1;min-width:0;padding:12px}
.dc-asset-panel{display:flex;flex-direction:column;gap:10px;width:340px;flex:none;padding:12px;border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-asset-preview{overflow:hidden;border-radius:9px;background:#0b0f17}
.dc-asset-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:10px}
.dc-asset-card{overflow:hidden;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-base,#fff);cursor:pointer;transition:border-color .15s,box-shadow .15s}
.dc-asset-card:hover{box-shadow:0 6px 18px rgba(0,0,0,.07)}
.dc-asset-card.selected{border-color:var(--dsw-alias-brand-primary,#247bbf);box-shadow:0 0 0 3px color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 16%,transparent)}
.dc-asset-thumb{position:relative}
.dc-asset-kind,.dc-asset-role{position:absolute;bottom:5px;padding:1px 5px;border-radius:5px;background:rgba(0,0,0,.62);color:#fff;font-size:10px}
.dc-asset-kind{right:5px}
.dc-asset-role{left:5px}
.dc-asset-body{display:flex;flex-direction:column;gap:3px;padding:7px 8px 8px}
.dc-asset-actions{display:flex;align-items:center;gap:2px;margin-top:3px}
.dc-asset-mini{width:72px;height:42px;flex:none;overflow:hidden;border-radius:6px;background:#0b0f17;cursor:pointer}
.dc-dropzone{display:flex;flex-direction:column;align-items:center;gap:6px;padding:16px;border:1.5px dashed var(--dsw-alias-border-l2,rgba(128,128,128,.45));border-radius:10px;color:var(--dsw-alias-label-secondary,#6e7781);cursor:pointer;transition:border-color .15s,background .15s}
.dc-dropzone:hover{border-color:var(--dsw-alias-brand-primary,#247bbf);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 6%,transparent)}
.dc-dropzone.busy{opacity:.7}

.dc-rail{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0;padding:10px}
.dc-rail-confirms{display:flex;flex-direction:column;gap:8px;flex:none;max-height:42%}
.dc-rail-body{display:flex;flex-direction:column;flex:1;min-height:0}
.dc-agent{display:flex;flex-direction:column;gap:8px;height:100%;min-height:0}
.dc-agent-head{display:flex;align-items:center;gap:6px}
.dc-agent-feed{display:flex;flex-direction:column;gap:8px;flex:1;min-height:0;padding-right:2px}
.dc-agent-welcome{display:flex;flex-direction:column;gap:6px}
.dc-quick-prompt{padding:7px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.22));border-radius:9px;background:var(--dsw-alias-bg-layer-1,#f6f7f9);color:inherit;font-size:12px;text-align:left;cursor:pointer;transition:border-color .15s,background .15s}
.dc-quick-prompt:hover{border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 50%,transparent);background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 7%,transparent)}
.dc-agent-live{display:flex;flex-direction:column;gap:6px;padding:8px;border:1px dashed color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 45%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 5%,transparent)}
.dc-agent-input{position:relative}
.dc-bubble{max-width:94%;padding:8px 10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));border-radius:11px;background:var(--dsw-alias-bg-layer-1,#f4f6f8);font-size:12.5px;white-space:pre-wrap;word-break:break-word}
.dc-bubble-user{align-self:flex-end;background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 28%,transparent)}
.dc-bubble-error{border-color:color-mix(in srgb,var(--dsw-alias-state-error-primary,#dc2626) 50%,transparent)}
.dc-caret{display:inline-block;width:6px;height:12px;margin-left:2px;background:currentColor;vertical-align:-1px;animation:dc-blink 1s steps(2) infinite}
@keyframes dc-blink{0%{opacity:1}100%{opacity:0}}
.dc-mention-menu{position:absolute;left:0;right:0;bottom:100%;z-index:30;max-height:220px;margin-bottom:6px;overflow:auto;border:1px solid var(--dsw-alias-border-l2,rgba(128,128,128,.35));border-radius:9px;background:var(--dsw-alias-bg-overlay,#fff);box-shadow:0 10px 26px rgba(0,0,0,.16)}
.dc-mention-item{padding:6px 10px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.1));font-size:12px;cursor:pointer}
.dc-mention-item:hover{background:color-mix(in srgb,currentColor 8%,transparent)}
.dc-tray{display:flex;flex-direction:column;gap:8px;min-height:0}
.dc-review-card{display:flex;flex-direction:column;gap:4px;padding:9px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:10px;background:var(--dsw-alias-bg-base,#fff)}
.dc-review-card.resolved{opacity:.66}
.dc-review-media{margin-top:4px}
.dc-diff-pre{max-height:150px;margin:0;padding:7px 9px;overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.16));border-radius:7px;background:color-mix(in srgb,currentColor 6%,transparent);font-family:inherit;font-size:11px;line-height:1.5;white-space:pre-wrap;word-break:break-word}
.dc-diff-after{border-color:color-mix(in srgb,var(--dsw-alias-state-success-primary,#10b981) 45%,transparent)}
.dc-confirm-card{display:flex;flex-direction:column;gap:5px;padding:9px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 55%,transparent);border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-state-warn-primary,#f59e0b) 9%,transparent)}
.dc-confirm-items{display:flex;flex-direction:column;gap:3px;max-height:110px;overflow:auto}
.dc-confirm-item{display:flex;align-items:center;gap:6px}
.dc-tasks{display:flex;flex-direction:column;gap:8px;min-height:0}

.dc-profile-card{display:flex;flex-direction:column;gap:6px;padding:10px;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:9px;background:var(--dsw-alias-bg-base,#fff)}
.dc-table-wrap{overflow:auto;border:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2));border-radius:9px}
.dc-table{width:100%;border-collapse:collapse;font-size:11.5px}
.dc-table th,.dc-table td{padding:6px 8px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.14));text-align:left;vertical-align:top;white-space:nowrap}
.dc-table th{position:sticky;top:0;z-index:1;background:var(--dsw-alias-bg-layer-2,#eef0f4);font-weight:600}
.dc-shortcuts{display:flex;flex-direction:column;gap:4px}
.dc-shortcut-row{display:flex;align-items:center;justify-content:space-between;padding:5px 2px;border-bottom:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.12))}

.dc-final{display:flex;height:100%;min-height:0}
.dc-final-main{display:flex;flex-direction:column;flex:1;min-width:0;padding:14px}
.dc-final-video{width:100%;max-height:64vh;border-radius:10px;background:#000}
.dc-final-waiting{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:10px;flex:1;color:var(--dsw-alias-label-secondary,#6e7781)}
.dc-final-list{width:320px;flex:none;padding:12px;border-left:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
.dc-final-item{display:flex;align-items:center;gap:8px;padding:8px;border:1px solid transparent;border-radius:9px;cursor:pointer}
.dc-final-item:hover{background:color-mix(in srgb,currentColor 7%,transparent)}
.dc-final-item.active{background:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 12%,transparent);border-color:color-mix(in srgb,var(--dsw-alias-brand-primary,#247bbf) 35%,transparent)}

@media (max-width:980px){
  .dc-bp-body{grid-template-columns:1fr}
  .dc-bp-left,.dc-bp-right{border:none}
  .dc-assets,.dc-final{flex-direction:column}
  .dc-asset-panel,.dc-final-list{width:auto;max-height:45%;border-left:none;border-top:1px solid var(--dsw-alias-border-l1,rgba(128,128,128,.2))}
  .dc-ws-rail{width:min(380px,92vw)}
  .dc-form-grid{grid-template-columns:1fr}
}
@media (prefers-reduced-motion:reduce){
  .dc-app *{animation-duration:.01ms!important;transition-duration:.01ms!important}
}
`
