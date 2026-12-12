import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Platform,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { captureRef } from 'react-native-view-shot';
import { ImagemPreparada, prepararImagemParaUpload } from '../utils/image';

export interface FotoSelecionada {
  uri: string;
  width: number;
  height: number;
}

interface MergeDocumentSectionProps {
  frente: FotoSelecionada | null;
  verso: FotoSelecionada | null;
  mergedImage: ImagemPreparada | null;
  mapaCalorUri: string | null;
  mostrarMapaCalor: boolean;
  onToggleMapaCalor: (mostrar: boolean) => void;
  showMissingHeatmapHint: boolean;
  disabled: boolean;
  onPickCamera: (lado: 'frente' | 'verso') => void;
  onPickGallery: (lado: 'frente' | 'verso') => void;
  onClearSide: (lado: 'frente' | 'verso') => void;
  onMerged: (imagem: ImagemPreparada) => void;
  onClearMerged: () => void;
  onError: (message: string) => void;
}

async function mergeOnWeb(
  frente: FotoSelecionada,
  verso: FotoSelecionada
): Promise<string> {
  const loadImg = (src: string) =>
    new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new window.Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = src;
    });

  const [imgFrente, imgVerso] = await Promise.all([
    loadImg(frente.uri),
    loadImg(verso.uri),
  ]);

  const targetHeight = 600;
  const gap = 12;
  const w1 = Math.round((imgFrente.width / imgFrente.height) * targetHeight);
  const w2 = Math.round((imgVerso.width / imgVerso.height) * targetHeight);

  const canvas = document.createElement('canvas');
  canvas.width = w1 + gap + w2;
  canvas.height = targetHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D indisponível');
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(imgFrente, 0, 0, w1, targetHeight);
  ctx.drawImage(imgVerso, w1 + gap, 0, w2, targetHeight);

  return canvas.toDataURL('image/jpeg', 0.85);
}

export function MergeDocumentSection({
  frente,
  verso,
  mergedImage,
  mapaCalorUri,
  mostrarMapaCalor,
  onToggleMapaCalor,
  showMissingHeatmapHint,
  disabled,
  onPickCamera,
  onPickGallery,
  onClearSide,
  onMerged,
  onClearMerged,
  onError,
}: MergeDocumentSectionProps) {
  const mergeViewRef = useRef<React.ComponentRef<typeof View>>(null);
  const [mesclando, setMesclando] = useState(false);

  const handleMesclar = async () => {
    if (!frente || !verso) {
      onError('Selecione as fotos da frente e do verso antes de mesclar.');
      return;
    }

    setMesclando(true);
    try {
      let mergedUri: string;
      if (Platform.OS === 'web') {
        mergedUri = await mergeOnWeb(frente, verso);
      } else {
        if (!mergeViewRef.current) {
          throw new Error('Área de mesclagem não encontrada.');
        }
        mergedUri = await captureRef(
          mergeViewRef as unknown as Parameters<typeof captureRef>[0],
          {
            format: 'jpg',
            quality: 0.9,
            result: 'tmpfile',
          }
        );
      }

      const preparada = await prepararImagemParaUpload(mergedUri);
      onMerged(preparada);
    } catch {
      onError('Não foi possível mesclar as imagens. Tente novamente.');
    } finally {
      setMesclando(false);
    }
  };

  const renderSlot = (
    lado: 'frente' | 'verso',
    titulo: string,
    foto: FotoSelecionada | null
  ) => (
    <View style={styles.slotCard}>
      <View style={styles.slotHeader}>
        <Text style={styles.slotTitle}>{titulo}</Text>
        {foto && (
          <TouchableOpacity
            onPress={() => onClearSide(lado)}
            disabled={disabled || mesclando}
          >
            <Text style={styles.removeText}>Remover</Text>
          </TouchableOpacity>
        )}
      </View>

      {foto ? (
        <Image
          source={{ uri: foto.uri }}
          style={styles.slotThumb}
          resizeMode="contain"
        />
      ) : (
        <View style={styles.slotEmpty}>
          <Ionicons name="id-card-outline" size={26} color="#94A3B8" />
          <Text style={styles.slotEmptyText}>Nenhuma foto</Text>
        </View>
      )}

      <View style={styles.slotActions}>
        <TouchableOpacity
          style={[styles.slotBtn, styles.slotBtnPrimary]}
          onPress={() => onPickCamera(lado)}
          disabled={disabled || mesclando}
        >
          <Ionicons name="camera" size={16} color="#FFFFFF" />
          <Text style={styles.slotBtnPrimaryText}>Câmera</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.slotBtn, styles.slotBtnSecondary]}
          onPress={() => onPickGallery(lado)}
          disabled={disabled || mesclando}
        >
          <Ionicons name="images-outline" size={16} color="#0F766E" />
          <Text style={styles.slotBtnSecondaryText}>Galeria</Text>
        </TouchableOpacity>
      </View>
    </View>
  );

  return (
    <View style={styles.container}>
      <Text style={styles.helperText}>
        Tire ou escolha frente e verso com recorte no enquadramento do
        documento e mescle lado a lado para análise.
      </Text>

      {!mergedImage ? (
        <>
          <View style={styles.slotsColumn}>
            {renderSlot('frente', '1. Frente do documento', frente)}
            {renderSlot('verso', '2. Verso do documento', verso)}
          </View>

          {frente && verso && (
            <View style={styles.previewSection}>
              <Text style={styles.previewLabel}>Prévia lado a lado</Text>
              <View
                ref={mergeViewRef}
                collapsable={false}
                style={styles.mergeCanvas}
              >
                <Image
                  source={{ uri: frente.uri }}
                  style={[
                    styles.mergePart,
                    {
                      aspectRatio:
                        frente.width > 0 && frente.height > 0
                          ? frente.width / frente.height
                          : 1.6,
                    },
                  ]}
                  resizeMode="contain"
                />
                <View style={styles.mergeDivider} />
                <Image
                  source={{ uri: verso.uri }}
                  style={[
                    styles.mergePart,
                    {
                      aspectRatio:
                        verso.width > 0 && verso.height > 0
                          ? verso.width / verso.height
                          : 1.6,
                    },
                  ]}
                  resizeMode="contain"
                />
              </View>
            </View>
          )}

          <TouchableOpacity
            style={[
              styles.mergeButton,
              (!frente || !verso || mesclando || disabled) &&
                styles.mergeButtonDisabled,
            ]}
            onPress={handleMesclar}
            disabled={!frente || !verso || mesclando || disabled}
          >
            {mesclando ? (
              <View style={styles.mergeButtonRow}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.mergeButtonText}>Mesclando imagens...</Text>
              </View>
            ) : (
              <View style={styles.mergeButtonRow}>
                <Ionicons name="layers-outline" size={18} color="#FFFFFF" />
                <Text style={styles.mergeButtonText}>
                  Mesclar Frente e Verso
                </Text>
              </View>
            )}
          </TouchableOpacity>
        </>
      ) : (
        <View style={styles.mergedWrapper}>
          <View style={styles.mergedImageBox}>
            <Image
              source={{ uri: mergedImage.uri }}
              style={styles.mergedImage}
              resizeMode="contain"
            />
            {mapaCalorUri && mostrarMapaCalor && (
              <Image
                source={{ uri: mapaCalorUri }}
                style={styles.heatmapOverlay}
                resizeMode="contain"
              />
            )}
            <View style={styles.mergedBadge}>
              <Ionicons
                name={
                  mapaCalorUri && mostrarMapaCalor ? 'flame' : 'layers-outline'
                }
                size={13}
                color="#FFFFFF"
              />
              <Text style={styles.mergedBadgeText}>
                {mapaCalorUri && mostrarMapaCalor
                  ? 'Mapa de calor sobreposto'
                  : 'Frente + Verso mesclados'}
              </Text>
            </View>
          </View>

          {showMissingHeatmapHint && (
            <Text style={styles.heatmapMissingText}>
              A API não retornou `mapa_calor_base64` nesta análise.
            </Text>
          )}

          {mapaCalorUri && (
            <View style={styles.heatmapToggleRow}>
              <TouchableOpacity
                style={[
                  styles.heatmapToggleBtn,
                  mostrarMapaCalor && styles.heatmapToggleBtnActive,
                ]}
                onPress={() => onToggleMapaCalor(true)}
              >
                <Ionicons
                  name="flame-outline"
                  size={15}
                  color={mostrarMapaCalor ? '#0F766E' : '#64748B'}
                />
                <Text
                  style={[
                    styles.heatmapToggleText,
                    mostrarMapaCalor && styles.heatmapToggleTextActive,
                  ]}
                >
                  Mapa de calor (IA)
                </Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.heatmapToggleBtn,
                  !mostrarMapaCalor && styles.heatmapToggleBtnActive,
                ]}
                onPress={() => onToggleMapaCalor(false)}
              >
                <Ionicons
                  name="image-outline"
                  size={15}
                  color={!mostrarMapaCalor ? '#0F766E' : '#64748B'}
                />
                <Text
                  style={[
                    styles.heatmapToggleText,
                    !mostrarMapaCalor && styles.heatmapToggleTextActive,
                  ]}
                >
                  Imagem mesclada
                </Text>
              </TouchableOpacity>
            </View>
          )}

          <View style={styles.mergedFooter}>
            <Text style={styles.mergedMeta}>
              Pronta para análise ({mergedImage.width}x{mergedImage.height}px)
            </Text>
            <TouchableOpacity onPress={onClearMerged} disabled={disabled}>
              <Text style={styles.removeText}>Refazer mesclagem</Text>
            </TouchableOpacity>
          </View>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: 12,
  },
  helperText: {
    fontSize: 13,
    color: '#475569',
    lineHeight: 18,
  },
  slotsColumn: {
    gap: 10,
  },
  slotCard: {
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 10,
    backgroundColor: '#F8FAFC',
    gap: 8,
  },
  slotHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  slotTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#0F172A',
  },
  removeText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#DC2626',
  },
  slotThumb: {
    width: '100%',
    height: 120,
    borderRadius: 8,
    backgroundColor: '#0F172A',
  },
  slotEmpty: {
    height: 84,
    borderRadius: 8,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: '#FFFFFF',
  },
  slotEmptyText: {
    fontSize: 12,
    color: '#64748B',
  },
  slotActions: {
    flexDirection: 'row',
    gap: 8,
  },
  slotBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    borderRadius: 10,
  },
  slotBtnPrimary: {
    backgroundColor: '#0F766E',
  },
  slotBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  slotBtnSecondary: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
  },
  slotBtnSecondaryText: {
    color: '#0F766E',
    fontSize: 13,
    fontWeight: '700',
  },
  previewSection: {
    gap: 6,
  },
  previewLabel: {
    fontSize: 12,
    fontWeight: '700',
    color: '#475569',
  },
  mergeCanvas: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 10,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#CBD5E1',
    padding: 6,
  },
  mergePart: {
    flex: 1,
  },
  mergeDivider: {
    width: 6,
    backgroundColor: '#FFFFFF',
  },
  mergeButton: {
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mergeButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
  mergeButtonRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  mergeButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  mergedWrapper: {
    gap: 8,
  },
  mergedImageBox: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  mergedImage: {
    width: '100%',
    height: 180,
    borderRadius: 12,
    backgroundColor: '#0F172A',
  },
  heatmapOverlay: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    width: '100%',
    height: '100%',
    opacity: 0.52,
  },
  mergedBadge: {
    position: 'absolute',
    top: 8,
    left: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(15, 23, 42, 0.78)',
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 999,
  },
  mergedBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
  },
  heatmapMissingText: {
    fontSize: 12,
    color: '#B45309',
  },
  heatmapToggleRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 3,
    gap: 4,
  },
  heatmapToggleBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 7,
    borderRadius: 8,
  },
  heatmapToggleBtnActive: {
    backgroundColor: '#FFFFFF',
  },
  heatmapToggleText: {
    fontSize: 12,
    fontWeight: '600',
    color: '#64748B',
  },
  heatmapToggleTextActive: {
    color: '#0F766E',
  },
  mergedFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  mergedMeta: {
    fontSize: 12,
    color: '#64748B',
  },
});
