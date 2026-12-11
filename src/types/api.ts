export type ModoClassificacao = 'texto' | 'imagem' | 'ambos';

export type ClasseRG = 'Invalidos' | 'RG_Antigo' | 'RG_novo';

export type ProbabilidadesRG = Record<ClasseRG, number>;

export interface PredicaoModelo {
  modelo: string;
  classe: ClasseRG;
  confianca: number;
  probabilidades: ProbabilidadesRG;
  mapa_calor_base64?: string | null;
}

export interface ResultadoResumo {
  classe_indicada: ClasseRG;
  concordam?: boolean;
  decisao?: string;
  confianca?: number;
}

export interface ClassificacaoResponse {
  modo: ModoClassificacao;
  resultado?: ResultadoResumo;
  classe_indicada?: ClasseRG;
  concordam?: boolean;
  texto?: PredicaoModelo;
  imagem?: PredicaoModelo;
}

export function getClasseIndicada(res: ClassificacaoResponse): ClasseRG {
  return res.resultado?.classe_indicada ?? res.classe_indicada ?? 'Invalidos';
}

export function getConcordam(res: ClassificacaoResponse): boolean | undefined {
  return res.resultado?.concordam ?? res.concordam;
}

export function getMapaCalorUri(res: ClassificacaoResponse | null): string | null {
  const raw = res?.imagem?.mapa_calor_base64;
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('data:image/')) return trimmed;
  return `data:image/png;base64,${trimmed}`;
}

export interface SaudeResponse {
  status: string;
}

export interface ClasseMeta {
  label: string;
  shortLabel: string;
  description: string;
  color: string;
  bgColor: string;
  borderColor: string;
  icon: 'checkmark-circle' | 'document-text' | 'alert-circle';
}

export const CLASSE_META: Record<ClasseRG, ClasseMeta> = {
  RG_novo: {
    label: 'CIN / RG Novo',
    shortLabel: 'RG Novo (CIN)',
    description: 'Carteira de Identidade Nacional (modelo novo).',
    color: '#0F766E',
    bgColor: '#CCFBF1',
    borderColor: '#5EEAD4',
    icon: 'checkmark-circle',
  },
  RG_Antigo: {
    label: 'RG Antigo',
    shortLabel: 'RG Antigo',
    description: 'Registro Geral estadual (modelo tradicional).',
    color: '#1D4ED8',
    bgColor: '#DBEAFE',
    borderColor: '#93C5FD',
    icon: 'document-text',
  },
  Invalidos: {
    label: 'Documento inválido / não reconhecido',
    shortLabel: 'Inválido',
    description: 'A imagem não corresponde a um RG válido ou está ilegível.',
    color: '#B91C1C',
    bgColor: '#FEE2E2',
    borderColor: '#FCA5A5',
    icon: 'alert-circle',
  },
};
