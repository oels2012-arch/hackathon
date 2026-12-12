/**
 * Vista previa del paywall (solo desarrollo y capturas).
 * ?escena=planes|pago|listo|tope  &recomendado=pro|negocio  &compra=prueba_pro|pro|negocio
 * &plan=gratis|pro|negocio  &prueba=1 (Pro en prueba)  &usados=0..180
 * Con `plan` no pregunta al servidor (datos de ejemplo).
 */
import '../estilo/tokens.css';
import '../estilo/panel.css';
import { abrirPaywall } from '.';
import type { Escena } from './Paywall';
import type { Compra, EstadoPlan, Plan, PlanPaga } from './api';

const q = new URLSearchParams(location.search);
const escena = (q.get('escena') ?? 'planes') as Escena;
const recomendado = (q.get('recomendado') ?? 'pro') as PlanPaga;
const compra = (q.get('compra') ?? undefined) as Compra | undefined;
const enPrueba = q.get('prueba') === '1';
const plan = q.get('plan') as Plan | null;
const usados = Number(q.get('usados') ?? 0);

const estado: EstadoPlan | undefined = plan === null ? undefined : plan === 'gratis'
  ? { plan, estado: null, desde: null, pruebaHasta: null, pruebaDisponible: q.get('sinprueba') !== '1', creditos: null, mensajes: null }
  : {
    plan, estado: enPrueba ? 'prueba' : 'activa', desde: null, pruebaHasta: null, pruebaDisponible: false,
    creditos: { incluidos: plan === 'negocio' ? 350 : 180, extra: 0, usados, restantes: Math.max(0, (plan === 'negocio' ? 350 : 180) - usados), pausado: usados >= (plan === 'negocio' ? 350 : 180) },
    mensajes: plan === 'negocio' ? { incluidos: 1500, usados: 0 } : null,
  };

const motivo = escena === 'tope' ? 'Se acabaron tus créditos de IA' : 'Analizar tus ventas con IA';
const abrir = () => void abrirPaywall(motivo, { recomendado, escena, estado, compra });

const boton = document.createElement('button');
boton.textContent = 'Abrir paywall';
boton.style.margin = '2rem';
boton.onclick = abrir;
document.getElementById('raiz')!.appendChild(boton);
abrir();
