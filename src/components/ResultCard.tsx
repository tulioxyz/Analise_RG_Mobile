import React, { useEffect, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import {
  CLASSE_META,
  ClasseRG,
  ClassificacaoResponse,
  getClasseIndicada,
  getConcordam,
  PredicaoModelo,
} from '../types/api';

interface ResultCardProps {
  resultado: ClassificacaoResponse;
}

const ORDEM_CLASSES: ClasseRG[] = ['RG_novo', 'RG_Antigo', 'Invalidos'];

function formatPercent(value: number): string {
  return `${(value * 100).toFixed(1)}%`;
}

function getMensagemPrincipal(classe: ClasseRG): string {
  switch (classe) {
    case 'RG_novo':
      return 'Este documento é um CIN / RG Novo.';
    case 'RG_Antigo':
      return 'Este documento é um RG Antigo.';
    case 'Invalidos':
      return 'Este documento é inválido ou não foi reconhecido.';
  }
}

function ModelBreakdown({
  titulo,
  predicao,
}: {
  titulo: string;
  predicao: PredicaoModelo;
}) {
  const meta = CLASSE_META[predicao.classe];

  return (
    <View style={styles.modelCard}>
      <View style={styles.modelHeader}>
        <View>
          <Text style={styles.modelTitle}>{titulo}</Text>
          <Text style={styles.modelSubtitle}>{predicao.modelo}</Text>
        </View>
        <View style={[styles.smallBadge, { backgroundColor: meta.bgColor }]}>
          <Text style={[styles.smallBadgeText, { color: meta.color }]}>
            {meta.shortLabel} ({formatPercent(predicao.confianca)})
          </Text>
        </View>
      </View>

      <View style={styles.probList}>
        {ORDEM_CLASSES.map((cls) => {
          const prob = predicao.probabilidades[cls] ?? 0;
          const clsMeta = CLASSE_META[cls];
          const isWinner = cls === predicao.classe;
          return (
            <View key={cls} style={styles.probRow}>
              <View style={styles.probLabelRow}>
                <Text
                  style={[
                    styles.probLabel,
                    isWinner && styles.probLabelWinner,
                  ]}
                >
                  {clsMeta.shortLabel}
                </Text>
                <Text
                  style={[
                    styles.probValue,
                    isWinner && styles.probLabelWinner,
                  ]}
                >
                  {formatPercent(prob)}
                </Text>
              </View>
              <View style={styles.barTrack}>
                <View
                  style={[
                    styles.barFill,
                    {
                      width: `${Math.min(100, Math.max(0, prob * 100))}%`,
                      backgroundColor: isWinner ? clsMeta.color : '#CBD5E1',
                    },
                  ]}
                />
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

export function ResultCard({ resultado }: ResultCardProps) {
  const [modalVisible, setModalVisible] = useState(false);
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    if (modalVisible) {
      const timer = setTimeout(() => {
        scrollRef.current?.scrollTo({ y: 0, animated: false });
      }, 0);
      return () => clearTimeout(timer);
    }
  }, [modalVisible]);

  const classeIndicada = getClasseIndicada(resultado);
  const concordam = getConcordam(resultado);
  const indicada = CLASSE_META[classeIndicada];
  const confiancaGeral = resultado.resultado?.confianca;
  const decisao = resultado.resultado?.decisao;

  return (
    <>
      {/* Card enxuto na tela principal */}
      <View
        style={[
          styles.heroCard,
          {
            backgroundColor: indicada.bgColor,
            borderColor: indicada.borderColor,
          },
        ]}
      >
        <View style={styles.heroHeaderRow}>
          <View style={styles.heroStatus}>
            <Ionicons name={indicada.icon} size={24} color={indicada.color} />
            <Text style={[styles.heroEyebrow, { color: indicada.color }]}>
              RESULTADO
            </Text>
          </View>

          <TouchableOpacity
            style={styles.detailsCornerButton}
            onPress={() => setModalVisible(true)}
            activeOpacity={0.75}
            accessibilityLabel="Ver detalhes completos da resposta"
          >
            <Ionicons
              name="information-circle-outline"
              size={18}
              color={indicada.color}
            />
            <Text style={[styles.detailsCornerText, { color: indicada.color }]}>
              Detalhes
            </Text>
          </TouchableOpacity>
        </View>

        <Text style={[styles.heroMessage, { color: indicada.color }]}>
          {getMensagemPrincipal(classeIndicada)}
        </Text>
      </View>

      {/* Pop-up com todas as informações do JSON */}
      <Modal
        visible={modalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setModalVisible(false)}
      >
        <View style={styles.modalRoot}>
          <Pressable
            style={styles.modalBackdrop}
            onPress={() => setModalVisible(false)}
          />
          <View style={styles.modalSheet}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Detalhes da Análise</Text>
              <TouchableOpacity
                onPress={() => setModalVisible(false)}
                hitSlop={10}
              >
                <Ionicons name="close" size={22} color="#64748B" />
              </TouchableOpacity>
            </View>

            <ScrollView
              ref={scrollRef}
              style={styles.modalScroll}
              contentContainerStyle={styles.modalScrollContent}
              showsVerticalScrollIndicator={true}
              nestedScrollEnabled={true}
            >
              {/* Resumo do bloco resultado */}
              <View style={styles.summaryCard}>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Classe indicada</Text>
                  <Text style={styles.summaryValue}>{indicada.label}</Text>
                </View>
                <View style={styles.summaryRow}>
                  <Text style={styles.summaryKey}>Modo</Text>
                  <Text style={styles.summaryValue}>{resultado.modo}</Text>
                </View>
                {decisao !== undefined && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Decisão</Text>
                    <Text style={styles.summaryValue}>{decisao}</Text>
                  </View>
                )}
                {typeof confiancaGeral === 'number' && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Confiança geral</Text>
                    <Text style={styles.summaryValue}>
                      {formatPercent(confiancaGeral)}
                    </Text>
                  </View>
                )}
                {typeof concordam === 'boolean' && (
                  <View style={styles.summaryRow}>
                    <Text style={styles.summaryKey}>Concordam</Text>
                    <Text style={styles.summaryValue}>
                      {concordam ? 'Sim' : 'Não'}
                    </Text>
                  </View>
                )}
              </View>

              {resultado.imagem && (
                <ModelBreakdown
                  titulo="Análise Visual (CNN)"
                  predicao={resultado.imagem}
                />
              )}

              {resultado.texto && (
                <ModelBreakdown
                  titulo="Análise de Texto (OCR)"
                  predicao={resultado.texto}
                />
              )}

              <View style={styles.jsonBox}>
                <Text style={styles.jsonTitle}>JSON completo da API</Text>
                <Text style={styles.jsonText}>
                  {JSON.stringify(
                    resultado,
                    (key, value) => {
                      if (
                        key === 'mapa_calor_base64' &&
                        typeof value === 'string' &&
                        value.length > 80
                      ) {
                        return `[imagem base64 — ${value.length} caracteres]`;
                      }
                      return value;
                    },
                    2
                  )}
                </Text>
              </View>
            </ScrollView>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 16,
    borderWidth: 1.5,
    padding: 16,
    gap: 10,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  heroStatus: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  heroEyebrow: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 0.8,
  },
  detailsCornerButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FFFFFFCC',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  detailsCornerText: {
    fontSize: 12,
    fontWeight: '700',
  },
  heroMessage: {
    fontSize: 20,
    fontWeight: '800',
    lineHeight: 26,
  },
  modalRoot: {
    flex: 1,
    justifyContent: 'center',
    padding: 16,
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
  },
  modalSheet: {
    backgroundColor: '#F8FAFC',
    borderRadius: 18,
    maxHeight: '85%',
    width: '100%',
    overflow: 'hidden',
  },
  modalScroll: {
    flexShrink: 1,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 18,
    paddingVertical: 14,
    backgroundColor: '#FFFFFF',
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  modalTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: '#0F172A',
  },
  modalScrollContent: {
    padding: 16,
    gap: 12,
  },
  summaryCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 8,
  },
  summaryRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  summaryKey: {
    fontSize: 13,
    color: '#64748B',
    fontWeight: '500',
    flexShrink: 0,
  },
  summaryValue: {
    flex: 1,
    flexShrink: 1,
    textAlign: 'right',
    fontSize: 13,
    color: '#0F172A',
    fontWeight: '700',
  },
  modelCard: {
    backgroundColor: '#FFFFFF',
    borderRadius: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  modelHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 8,
  },
  modelTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  modelSubtitle: {
    fontSize: 12,
    color: '#64748B',
  },
  smallBadge: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  smallBadgeText: {
    fontSize: 12,
    fontWeight: '700',
  },
  probList: {
    gap: 8,
  },
  probRow: {
    gap: 4,
  },
  probLabelRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  probLabel: {
    fontSize: 13,
    color: '#475569',
    fontWeight: '500',
  },
  probLabelWinner: {
    color: '#0F172A',
    fontWeight: '700',
  },
  probValue: {
    fontSize: 13,
    color: '#475569',
    fontVariant: ['tabular-nums'],
  },
  barTrack: {
    height: 7,
    backgroundColor: '#F1F5F9',
    borderRadius: 999,
    overflow: 'hidden',
  },
  barFill: {
    height: '100%',
    borderRadius: 999,
  },
  jsonBox: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    padding: 14,
    gap: 8,
  },
  jsonTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#94A3B8',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  jsonText: {
    fontSize: 12,
    lineHeight: 18,
    color: '#E2E8F0',
    fontFamily: 'monospace',
  },
});
