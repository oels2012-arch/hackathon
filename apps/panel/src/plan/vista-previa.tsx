/**
 * Vista previa del paywall (solo desarrollo y capturas).
 * ?escena=planes|pago|listo|tope  &recomendado=pro|pro_recepcionista  &plan=gratis|pro  &usados=0..180
 * Con `plan` no pregunta al servidor (datos de ejemplo).
 */
import '../estilo/tokens.css';
import '../estilo/panel.css';
import { abrirPaywall } from '.';
import type { Escena } from './Paywall';
import type { Compra, EstadoPlan, Plan } from './api';

const q = new URLSearchParams(location.search);
const escena = (q.get('escena') ?? 'planes') as Escena;
const recomendado = (q.get('recomendado') ?? 'pro') as Compra;
const plan = q.get('plan') as Plan | null;
const usados = Number(q.get('usados') ?? 0);

const estado: EstadoPlan | undefined = plan === null ? undefined : plan === 'gratis'
  ? { plan, desde: null, creditos: null, mensajes: null }
  : { plan, desde: null, creditos: { incluidos: 180, extra: 0, usados, restantes: Math.max(0, 180 - usados), pausado: usados >= 180 }, mensajes: null };

const motivo = escena === 'tope' ? 'Se acabaron tus créditos de IA' : 'Analizar tus ventas con IA';
const abrir = () => void abrirPaywall(motivo, { recomendado, escena, estado });

const boton = document.createElement('button');
boton.textContent = 'Abrir paywall';
boton.style.margin = '2rem';
boton.onclick = abrir;
document.getElementById('raiz')!.appendChild(boton);
abrir();
