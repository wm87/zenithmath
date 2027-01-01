import { useEffect, useLayoutEffect, useRef, useState, type ComponentType } from 'react';
import {
  Activity,
  ArrowRight,
  BarChart3,
  BookOpen,
  Boxes,
  Calculator,
  ChevronDown,
  Hash,
  MessageSquare,
  Move3D,
} from 'lucide-react';
import MatrixModule from '@zenithmath/matrices';
import NumberTheoryModule from './modules/number-theory/NumberTheoryModule';
import VectorGeometryModule from './modules/vector-geometry/VectorGeometryModule';
import { PlatformPage } from './pages/PlatformPages';
import { appPath, appRoute } from './appPaths';

type ModuleView =
  | { kind: 'component'; component: ComponentType }
  | { kind: 'iframe'; src: string };

interface ModuleDefinition {
  href: string;
  title: string;
  eyebrow: string;
  description: string;
  details: string;
  Icon: typeof Calculator;
  view: ModuleView;
}

const PRODUCT_MODULES = [
  {
    href: '/modules/matrices',
    title: 'Lineare Algebra',
    eyebrow: 'MATRIZEN & SOLVER',
    description: 'Matrizen bearbeiten, lineare Systeme lösen und numerische Ergebnisse nachvollziehbar prüfen.',
    details: 'Operationen, Zerlegungen, Solver und Verifikation',
    Icon: Calculator,
    view: { kind: 'component', component: MatrixModule },
  },
  {
    href: '/modules/geometry',
    title: 'Geometrie & Analysis',
    eyebrow: 'KONSTRUKTION & FUNKTIONEN',
    description: 'Dynamische Konstruktionen, Funktionsgraphen, 3D-Ansichten, CAS und Tabellen in einem Arbeitsraum.',
    details: 'Geometrie, Graphen, CAS und Tabellen',
    Icon: Activity,
    view: { kind: 'iframe', src: '/geometry/?embedded=1' },
  },
  {
    href: '/modules/statistics',
    title: 'Stochastik & Datenanalyse',
    eyebrow: 'WAHRSCHEINLICHKEIT & STATISTIK',
    description: 'Untersuche Stichproben, Verteilungen und Zusammenhänge mit nachvollziehbaren statistischen Verfahren.',
    details: 'Deskription, Inferenz, Regression und Berichte',
    Icon: BarChart3,
    view: { kind: 'iframe', src: '/statistics-app/?embedded=1' },
  },
  {
    href: '/modules/number-theory',
    title: 'Zahlentheorie',
    eyebrow: 'ZAHLEN & PRIMZAHLEN',
    description: 'Untersuche Teilbarkeit, Primzahlen, Faktorisierungen und Restklassen mit exakten Ganzzahlrechnungen.',
    details: 'ggT/kgV, Primzahlen, Primfaktoren, Modulo und Sieb',
    Icon: Hash,
    view: { kind: 'component', component: NumberTheoryModule },
  },
  {
    href: '/modules/vector-geometry',
    title: 'Vektorgeometrie',
    eyebrow: 'VEKTOREN & 3D-GEOMETRIE',
    description: 'Berechne Vektoren und untersuche Lagebeziehungen von Geraden und Ebenen im dreidimensionalen Raum.',
    details: 'Vektorrechnung, Geraden, Ebenen und Schnittpunkte',
    Icon: Move3D,
    view: { kind: 'component', component: VectorGeometryModule },
  },
] as const satisfies readonly ModuleDefinition[];

type ModuleHref = (typeof PRODUCT_MODULES)[number]['href'];

function ZenithHeader({ activeModule, activePage }: { activeModule?: ModuleHref; activePage?: string }) {
  const [isModuleMenuOpen, setIsModuleMenuOpen] = useState(false);
  const moduleMenuRef = useRef<HTMLDivElement>(null);
  const moduleTriggerRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!isModuleMenuOpen) return;

    const handlePointerDown = (event: PointerEvent) => {
      if (event.target instanceof Node && !moduleMenuRef.current?.contains(event.target)) {
        setIsModuleMenuOpen(false);
      }
    };
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsModuleMenuOpen(false);
        moduleTriggerRef.current?.focus();
      }
    };

    document.addEventListener('pointerdown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('pointerdown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isModuleMenuOpen]);

  return (
    <header className={activeModule ? 'zm-header has-active-module' : 'zm-header'}>
      <a className="zm-brand" href={appPath('/')} aria-label="ZenithMath, Modulauswahl">
        <span className="zm-brand-mark" aria-hidden="true"><img src={appPath('/zenithmath.svg')} alt="" /></span>
        <span className="zm-brand-copy">
          <strong>ZenithMath</strong>
          <small>MATHEMATIK · WORKSPACE</small>
        </span>
      </a>
      <nav className="zm-module-nav" aria-label="Hauptnavigation">
        <div className="zm-module-picker" ref={moduleMenuRef}>
          <button
            ref={moduleTriggerRef}
            className="zm-module-trigger"
            type="button"
            aria-expanded={isModuleMenuOpen}
            aria-controls="zm-module-menu"
            onClick={() => {
              setIsModuleMenuOpen((open) => !open);
            }}
          >
            <Boxes aria-hidden="true" />
            <span>Module</span>
            <ChevronDown aria-hidden="true" />
          </button>
          {isModuleMenuOpen && (
            <div className="zm-module-menu" id="zm-module-menu">
              <p className="zm-module-menu-label">ARBEITSBEREICHE</p>
              {PRODUCT_MODULES.map((module) => {
                const Icon = module.Icon;
                const isActive = activeModule === module.href;
                return (
                  <a
                    key={module.href}
                    href={appPath(module.href)}
                    className={isActive ? 'zm-module-option is-active' : 'zm-module-option'}
                    aria-current={isActive ? 'page' : undefined}
                    aria-label={module.title}
                    onClick={() => {
                      setIsModuleMenuOpen(false);
                    }}
                  >
                    <span className="zm-module-option-icon"><Icon aria-hidden="true" /></span>
                    <span className="zm-module-option-copy">
                      <strong>{module.title}</strong>
                      <small>{module.details}</small>
                    </span>
                    {isActive && <span className="zm-module-active-label">AKTIV</span>}
                  </a>
                );
              })}
            </div>
          )}
        </div>
        <a className="zm-header-link" href={appPath('/hilfe')} aria-current={activePage === '/hilfe' ? 'page' : undefined}>
          <BookOpen aria-hidden="true" />
          Hilfe
        </a>
        <a className="zm-header-link" href={appPath('/feedback')} aria-current={activePage === '/feedback' ? 'page' : undefined}>
          <MessageSquare aria-hidden="true" />
          Feedback
        </a>
      </nav>
    </header>
  );
}

function ZenithFooter({ label }: { label: string }) {
  return (
    <footer className="zm-footer">
      <span>{label}</span>
      <nav className="zm-footer-nav" aria-label="Informationen und Support">
        <a href={appPath('/hilfe')}>Hilfe</a>
        <a href={appPath('/feedback')}>Feedback</a>
        <a href={appPath('/impressum')}>Impressum</a>
        <a href={appPath('/datenschutz')}>Datenschutz</a>
      </nav>
    </footer>
  );
}

function ModuleLanding() {
  return (
    <div className="zm-app zm-landing">
      <ZenithHeader />
      <main className="zm-landing-main">
        <section className="zm-hero" aria-labelledby="zm-title">
          <p className="zm-eyebrow">EIN PRODUKT · MODULAR ERWEITERBAR</p>
          <h1 id="zm-title">Mathematik, <span>klar verbunden.</span></h1>
          <p className="zm-hero-copy">
            Wähle den passenden Arbeitsraum. Deine Module gehören zu einer gemeinsamen Plattform,
            jedes mit den Werkzeugen für seine Aufgabe.
          </p>
        </section>
        <section className="zm-module-grid" aria-label="Verfügbare Module">
          {PRODUCT_MODULES.map((module) => {
            const Icon = module.Icon;
            return (
              <a className="zm-module-card" href={appPath(module.href)} key={module.href}>
                <div className="zm-card-topline">
                  <span className="zm-card-icon"><Icon aria-hidden="true" /></span>
                  <span className="zm-card-status"><span aria-hidden="true" /> VERFÜGBAR</span>
                </div>
                <p className="zm-card-eyebrow">{module.eyebrow}</p>
                <h2>{module.title}</h2>
                <p className="zm-card-description">{module.description}</p>
                <span className="zm-card-details">{module.details}</span>
                <span className="zm-card-action">Modul öffnen <ArrowRight aria-hidden="true" /></span>
              </a>
            );
          })}
        </section>
      </main>
      <ZenithFooter label="ZenithMath · Wähle einen Arbeitsraum." />
    </div>
  );
}

function ModuleFrame({ module }: { module: (typeof PRODUCT_MODULES)[number] }) {
  return (
    <div className="zm-app zm-module-frame">
      <ZenithHeader activeModule={module.href} />
      {module.view.kind === 'component' ? (
        <div className="zm-module-content"><module.view.component /></div>
      ) : (
        <iframe className="zm-module-iframe" title={`ZenithMath: ${module.title}`} src={appPath(module.view.src)} />
      )}
      <ZenithFooter label={`ZenithMath · ${module.title}`} />
    </div>
  );
}

function PlatformPageFrame({ path }: { path: string }) {
  return (
    <div className="zm-app zm-platform-page">
      <ZenithHeader activePage={path} />
      <main className="zm-platform-main">
        <PlatformPage path={path} />
      </main>
      <ZenithFooter label="ZenithMath · Mathematik-Workspace" />
    </div>
  );
}

export default function App() {
  useLayoutEffect(() => {
    document.documentElement.removeAttribute('data-app-loading');
  }, []);

  const pathname = appRoute(window.location.pathname);
  const activeModule = PRODUCT_MODULES.find((module) => module.href === pathname);
  const platformPath = ['/hilfe', '/feedback', '/impressum', '/datenschutz'].includes(pathname);

  if (activeModule) return <ModuleFrame module={activeModule} />;
  if (platformPath) return <PlatformPageFrame path={pathname} />;
  return <ModuleLanding />;
}
