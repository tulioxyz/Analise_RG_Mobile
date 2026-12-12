import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { StatusBar } from 'expo-status-bar';
import * as ImagePicker from 'expo-image-picker';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';

import { ResultCard } from './src/components/ResultCard';
import { DocumentCameraModal } from './src/components/DocumentCameraModal';
import {
  FotoSelecionada,
  MergeDocumentSection,
} from './src/components/MergeDocumentSection';
import {
  AmbienteServidor,
  ServerSettingsModal,
} from './src/components/ServerSettingsModal';
import {
  ApiError,
  classificarArquivo,
  classificarPorUrl,
  DEFAULT_LOCAL_URL,
  PRODUCAO_URL,
  verificarSaude,
} from './src/services/api';
import {
  ClassificacaoResponse,
  getMapaCalorUri,
  ModoClassificacao,
} from './src/types/api';
import { ImagemPreparada, prepararImagemParaUpload } from './src/utils/image';

type StatusServidor = 'verificando' | 'online' | 'offline';
type FonteEntrada = 'arquivo' | 'mesclar' | 'url';

const MODOS: { value: ModoClassificacao; label: string; hint: string }[] = [
  { value: 'ambos', label: 'Ambos', hint: 'Imagem + Texto' },
  { value: 'imagem', label: 'Imagem', hint: 'CNN visual' },
  { value: 'texto', label: 'Texto', hint: 'OCR + XGBoost' },
];

function MainScreen() {
  const [ambiente, setAmbiente] = useState<AmbienteServidor>('producao');
  const [localUrl, setLocalUrl] = useState<string>(DEFAULT_LOCAL_URL);
  const [settingsVisible, setSettingsVisible] = useState(false);

  const [statusServidor, setStatusServidor] =
    useState<StatusServidor>('verificando');

  const [fonte, setFonte] = useState<FonteEntrada>('arquivo');
  const [modo, setModo] = useState<ModoClassificacao>('ambos');

  const [imagem, setImagem] = useState<ImagemPreparada | null>(null);
  const [frente, setFrente] = useState<FotoSelecionada | null>(null);
  const [verso, setVerso] = useState<FotoSelecionada | null>(null);
  const [imagemMesclada, setImagemMesclada] = useState<ImagemPreparada | null>(
    null
  );
  const [cameraModalLado, setCameraModalLado] = useState<
    'frente' | 'verso' | null
  >(null);
  const [imageUrl, setImageUrl] = useState<string>('');

  const [carregandoImagem, setCarregandoImagem] = useState(false);
  const [analisando, setAnalisando] = useState(false);
  const [erro, setErro] = useState<string | null>(null);
  const [resultado, setResultado] = useState<ClassificacaoResponse | null>(
    null
  );
  const [mostrarMapaCalor, setMostrarMapaCalor] = useState(true);

  const baseUrl = ambiente === 'producao' ? PRODUCAO_URL : localUrl;
  const mapaCalorUri =
    resultado && (resultado.modo === 'ambos' || resultado.modo === 'imagem')
      ? getMapaCalorUri(resultado)
      : null;

  const checarSaude = useCallback(async () => {
    setStatusServidor('verificando');
    try {
      const res = await verificarSaude(baseUrl);
      setStatusServidor(res.status === 'ok' ? 'online' : 'offline');
    } catch {
      setStatusServidor('offline');
    }
  }, [baseUrl]);

  // Acorda o servidor Render em segundo plano ao abrir o app ou trocar de servidor
  useEffect(() => {
    checarSaude();
  }, [checarSaude]);

  const processarAsset = async (asset: ImagePicker.ImagePickerAsset) => {
    setCarregandoImagem(true);
    setErro(null);
    setResultado(null);
    try {
      const preparada = await prepararImagemParaUpload(
        asset.uri,
        asset.width,
        asset.height
      );
      setImagem(preparada);
    } catch {
      setErro('Não foi possível processar a imagem selecionada.');
    } finally {
      setCarregandoImagem(false);
    }
  };

  const capturarImagem = async (
    origem: 'camera' | 'galeria'
  ): Promise<ImagePicker.ImagePickerAsset | null> => {
    setErro(null);
    if (origem === 'camera') {
      const perm = await ImagePicker.requestCameraPermissionsAsync();
      if (!perm.granted) {
        Alert.alert(
          'Permissão necessária',
          'Autorize o acesso à câmera nas configurações do aparelho para fotografar o RG.'
        );
        return null;
      }

      const res = await ImagePicker.launchCameraAsync({
        mediaTypes: ['images'],
        quality: 0.9,
        allowsEditing: false,
      });

      return !res.canceled && res.assets[0] ? res.assets[0] : null;
    }

    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert(
        'Permissão necessária',
        'Autorize o acesso à galeria para escolher uma foto do RG.'
      );
      return null;
    }

    const res = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ['images'],
      quality: 0.9,
      allowsEditing: false,
    });

    return !res.canceled && res.assets[0] ? res.assets[0] : null;
  };

  const abrirCamera = async () => {
    const asset = await capturarImagem('camera');
    if (asset) {
      await processarAsset(asset);
    }
  };

  const abrirGaleria = async () => {
    const asset = await capturarImagem('galeria');
    if (asset) {
      await processarAsset(asset);
    }
  };

  const aplicarFotoLado = (lado: 'frente' | 'verso', foto: FotoSelecionada) => {
    setErro(null);
    setResultado(null);
    setImagemMesclada(null);
    if (lado === 'frente') {
      setFrente(foto);
    } else {
      setVerso(foto);
    }
  };

  const selecionarLadoMesclagem = async (
    origem: 'camera' | 'galeria',
    lado: 'frente' | 'verso'
  ) => {
    if (origem === 'camera' && Platform.OS !== 'web') {
      setErro(null);
      setCameraModalLado(lado);
      return;
    }
    const asset = await capturarImagem(origem);
    if (!asset) return;

    aplicarFotoLado(lado, {
      uri: asset.uri,
      width: asset.width,
      height: asset.height,
    });
  };

  const analisarDocumento = async () => {
    setErro(null);
    setResultado(null);

    if (fonte === 'arquivo' && !imagem) {
      setErro('Tire uma foto ou escolha uma imagem da galeria antes de analisar.');
      return;
    }

    if (fonte === 'mesclar' && !imagemMesclada) {
      setErro('Mescle as fotos de frente e verso antes de classificar.');
      return;
    }

    if (fonte === 'url' && !imageUrl.trim()) {
      setErro('Informe a URL HTTPS pública da imagem do RG.');
      return;
    }

    setAnalisando(true);
    try {
      const res =
        fonte === 'arquivo' && imagem
          ? await classificarArquivo(baseUrl, imagem, modo)
          : fonte === 'mesclar' && imagemMesclada
            ? await classificarArquivo(baseUrl, imagemMesclada, modo)
            : await classificarPorUrl(baseUrl, imageUrl, modo);

      setResultado(res);
      setMostrarMapaCalor(true);
      setStatusServidor('online');
    } catch (err) {
      if (err instanceof ApiError) {
        setErro(err.message);
      } else {
        setErro('Ocorreu um erro inesperado ao classificar o documento.');
      }
    } finally {
      setAnalisando(false);
    }
  };

  const podeAnalisar =
    !analisando &&
    !carregandoImagem &&
    (fonte === 'arquivo'
      ? Boolean(imagem)
      : fonte === 'mesclar'
        ? Boolean(imagemMesclada)
        : imageUrl.trim().length > 0);

  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'left', 'right']}>
      <StatusBar style="dark" />
      <KeyboardAvoidingView
        style={styles.flex}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          {/* Cabeçalho */}
          <View style={styles.header}>
            <View style={styles.headerTextBlock}>
              <Text style={styles.title}>Análise de RG</Text>
              <Text style={styles.subtitle}>
                Classificação automática entre CIN (RG Novo) e RG Antigo
              </Text>
            </View>
            <TouchableOpacity
              style={styles.settingsButton}
              onPress={() => setSettingsVisible(true)}
              accessibilityLabel="Configurar servidor da API"
            >
              <Ionicons name="settings-outline" size={22} color="#334155" />
            </TouchableOpacity>
          </View>

          {/* Status do servidor */}
          <View style={styles.statusBar}>
            <TouchableOpacity
              style={styles.statusLeft}
              onPress={checarSaude}
              activeOpacity={0.75}
            >
              {statusServidor === 'verificando' ? (
                <ActivityIndicator size="small" color="#0F766E" />
              ) : (
                <View
                  style={[
                    styles.statusDot,
                    {
                      backgroundColor:
                        statusServidor === 'online' ? '#10B981' : '#EF4444',
                    },
                  ]}
                />
              )}
              <Text style={styles.statusText}>
                {statusServidor === 'verificando'
                  ? 'Acordando servidor...'
                  : statusServidor === 'online'
                    ? `Servidor online (${ambiente === 'producao' ? 'Render' : 'Local'})`
                    : 'Servidor indisponível — toque para tentar'}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.switchServerPill}
              onPress={() => setSettingsVisible(true)}
            >
              <Text style={styles.switchServerText}>Trocar</Text>
            </TouchableOpacity>
          </View>

          {/* Seleção da fonte (Arquivo vs Mesclar vs URL) */}
          <View style={styles.card}>
            <View style={styles.tabRow}>
              <TouchableOpacity
                style={[styles.tab, fonte === 'arquivo' && styles.tabActive]}
                onPress={() => {
                  setFonte('arquivo');
                  setErro(null);
                  setResultado(null);
                }}
              >
                <Ionicons
                  name="camera-outline"
                  size={16}
                  color={fonte === 'arquivo' ? '#0F766E' : '#64748B'}
                />
                <Text
                  style={[
                    styles.tabText,
                    fonte === 'arquivo' && styles.tabTextActive,
                  ]}
                >
                  Foto
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.tab,
                  styles.tabMerge,
                  fonte === 'mesclar' && styles.tabActive,
                ]}
                onPress={() => {
                  setFonte('mesclar');
                  setErro(null);
                  setResultado(null);
                }}
              >
                <Ionicons
                  name="layers-outline"
                  size={15}
                  color={fonte === 'mesclar' ? '#0F766E' : '#64748B'}
                />
                <Text
                  numberOfLines={1}
                  style={[
                    styles.tabText,
                    fonte === 'mesclar' && styles.tabTextActive,
                  ]}
                >
                  Frente + Verso
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.tab, fonte === 'url' && styles.tabActive]}
                onPress={() => {
                  setFonte('url');
                  setErro(null);
                  setResultado(null);
                }}
              >
                <Ionicons
                  name="link-outline"
                  size={16}
                  color={fonte === 'url' ? '#0F766E' : '#64748B'}
                />
                <Text
                  style={[
                    styles.tabText,
                    fonte === 'url' && styles.tabTextActive,
                  ]}
                >
                  URL
                </Text>
              </TouchableOpacity>
            </View>

            {fonte === 'arquivo' ? (
              <View style={styles.sourceBody}>
                {imagem ? (
                  <View style={styles.previewWrapper}>
                    <View style={styles.previewImageBox}>
                      <Image
                        source={{ uri: imagem.uri }}
                        style={styles.previewImage}
                        resizeMode="contain"
                      />
                      {mapaCalorUri && mostrarMapaCalor && (
                        <Image
                          source={{ uri: mapaCalorUri }}
                          style={styles.heatmapOverlay}
                          resizeMode="contain"
                        />
                      )}
                      {mapaCalorUri && (
                        <View style={styles.heatmapBadge}>
                          <Ionicons
                            name={mostrarMapaCalor ? 'flame' : 'image-outline'}
                            size={13}
                            color="#FFFFFF"
                          />
                          <Text style={styles.heatmapBadgeText}>
                            {mostrarMapaCalor
                              ? 'Mapa de calor sobreposto'
                              : 'Imagem original'}
                          </Text>
                        </View>
                      )}
                    </View>

                    {resultado &&
                      (resultado.modo === 'ambos' ||
                        resultado.modo === 'imagem') &&
                      !mapaCalorUri && (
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
                          onPress={() => setMostrarMapaCalor(true)}
                        >
                          <Ionicons
                            name="flame-outline"
                            size={15}
                            color={mostrarMapaCalor ? '#0F766E' : '#64748B'}
                          />
                          <Text
                            style={[
                              styles.heatmapToggleText,
                              mostrarMapaCalor &&
                                styles.heatmapToggleTextActive,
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
                          onPress={() => setMostrarMapaCalor(false)}
                        >
                          <Ionicons
                            name="image-outline"
                            size={15}
                            color={!mostrarMapaCalor ? '#0F766E' : '#64748B'}
                          />
                          <Text
                            style={[
                              styles.heatmapToggleText,
                              !mostrarMapaCalor &&
                                styles.heatmapToggleTextActive,
                            ]}
                          >
                            Foto original
                          </Text>
                        </TouchableOpacity>
                      </View>
                    )}

                    <View style={styles.previewFooter}>
                      <Text style={styles.previewMeta}>
                        Otimizada para envio ({imagem.width}x{imagem.height}px)
                      </Text>
                      <TouchableOpacity
                        onPress={() => {
                          setImagem(null);
                          setResultado(null);
                          setErro(null);
                        }}
                      >
                        <Text style={styles.clearLink}>Remover</Text>
                      </TouchableOpacity>
                    </View>
                  </View>
                ) : (
                  <View style={styles.placeholderBox}>
                    <Ionicons
                      name="id-card-outline"
                      size={42}
                      color="#94A3B8"
                    />
                    <Text style={styles.placeholderText}>
                      Fotografe o RG todo (frente e verso juntos) em local bem
                      iluminado
                    </Text>
                  </View>
                )}

                {carregandoImagem && (
                  <View style={styles.optimizingRow}>
                    <ActivityIndicator size="small" color="#0F766E" />
                    <Text style={styles.optimizingText}>
                      Comprimindo e redimensionando imagem...
                    </Text>
                  </View>
                )}

                <View style={styles.captureActions}>
                  <TouchableOpacity
                    style={[styles.captureBtn, styles.captureBtnPrimary]}
                    onPress={abrirCamera}
                    disabled={analisando || carregandoImagem}
                  >
                    <Ionicons name="camera" size={20} color="#FFFFFF" />
                    <Text style={styles.captureBtnPrimaryText}>Tirar Foto</Text>
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.captureBtn, styles.captureBtnSecondary]}
                    onPress={abrirGaleria}
                    disabled={analisando || carregandoImagem}
                  >
                    <Ionicons name="images-outline" size={20} color="#0F766E" />
                    <Text style={styles.captureBtnSecondaryText}>Galeria</Text>
                  </TouchableOpacity>
                </View>
              </View>
            ) : fonte === 'mesclar' ? (
              <MergeDocumentSection
                frente={frente}
                verso={verso}
                mergedImage={imagemMesclada}
                mapaCalorUri={mapaCalorUri}
                mostrarMapaCalor={mostrarMapaCalor}
                onToggleMapaCalor={setMostrarMapaCalor}
                showMissingHeatmapHint={Boolean(
                  resultado &&
                    (resultado.modo === 'ambos' ||
                      resultado.modo === 'imagem') &&
                    !mapaCalorUri
                )}
                disabled={analisando}
                onPickCamera={(lado) => selecionarLadoMesclagem('camera', lado)}
                onPickGallery={(lado) =>
                  selecionarLadoMesclagem('galeria', lado)
                }
                onClearSide={(lado) => {
                  setResultado(null);
                  setErro(null);
                  if (lado === 'frente') setFrente(null);
                  else setVerso(null);
                }}
                onMerged={(prep) => {
                  setErro(null);
                  setResultado(null);
                  setImagemMesclada(prep);
                }}
                onClearMerged={() => {
                  setImagemMesclada(null);
                  setResultado(null);
                  setErro(null);
                }}
                onError={(msg) => setErro(msg)}
              />
            ) : (
              <View style={styles.sourceBody}>
                <Text style={styles.inputLabel}>
                  URL pública da imagem (somente HTTPS direto)
                </Text>
                <TextInput
                  style={styles.urlInput}
                  value={imageUrl}
                  onChangeText={(text) => {
                    setImageUrl(text);
                    if (erro) setErro(null);
                  }}
                  placeholder="https://exemplo.com/rg.jpg"
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardType="url"
                />
                {mapaCalorUri && (
                  <View style={styles.previewImageBox}>
                    <Image
                      source={{ uri: mapaCalorUri }}
                      style={styles.previewImage}
                      resizeMode="contain"
                    />
                    <View style={styles.heatmapBadge}>
                      <Ionicons name="flame" size={13} color="#FFFFFF" />
                      <Text style={styles.heatmapBadgeText}>
                        Mapa de calor da IA
                      </Text>
                    </View>
                  </View>
                )}
              </View>
            )}
          </View>

          {/* Modo de classificação */}
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Modo de Análise</Text>
            <View style={styles.modeRow}>
              {MODOS.map((item) => {
                const active = modo === item.value;
                return (
                  <TouchableOpacity
                    key={item.value}
                    style={[styles.modePill, active && styles.modePillActive]}
                    onPress={() => setModo(item.value)}
                    disabled={analisando}
                  >
                    <Text
                      style={[
                        styles.modeLabel,
                        active && styles.modeLabelActive,
                      ]}
                    >
                      {item.label}
                    </Text>
                    <Text
                      style={[
                        styles.modeHint,
                        active && styles.modeHintActive,
                      ]}
                    >
                      {item.hint}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>

          {/* Botão principal */}
          <TouchableOpacity
            style={[
              styles.analyzeButton,
              !podeAnalisar && styles.analyzeButtonDisabled,
            ]}
            onPress={analisarDocumento}
            disabled={!podeAnalisar}
          >
            {analisando ? (
              <View style={styles.analyzingRow}>
                <ActivityIndicator size="small" color="#FFFFFF" />
                <Text style={styles.analyzeButtonText}>Analisando RG...</Text>
              </View>
            ) : (
              <View style={styles.analyzingRow}>
                <Ionicons name="scan-outline" size={20} color="#FFFFFF" />
                <Text style={styles.analyzeButtonText}>
                  Classificar Documento
                </Text>
              </View>
            )}
          </TouchableOpacity>

          {analisando && (
            <Text style={styles.coldStartHint}>
              A primeira análise pode levar até 60s se o servidor gratuito do
              Render estiver acordando.
            </Text>
          )}

          {/* Erro */}
          {erro && (
            <View style={styles.errorBox}>
              <Ionicons name="warning-outline" size={20} color="#B91C1C" />
              <Text style={styles.errorText}>{erro}</Text>
            </View>
          )}

          {/* Resultado */}
          {resultado && <ResultCard resultado={resultado} />}
        </ScrollView>
      </KeyboardAvoidingView>

      <ServerSettingsModal
        visible={settingsVisible}
        ambiente={ambiente}
        localUrl={localUrl}
        onClose={() => setSettingsVisible(false)}
        onSave={(novoEnv, novaLocalUrl) => {
          setAmbiente(novoEnv);
          setLocalUrl(novaLocalUrl);
        }}
      />

      <DocumentCameraModal
        visible={cameraModalLado !== null}
        lado={cameraModalLado ?? 'frente'}
        onClose={() => setCameraModalLado(null)}
        onCapture={(foto) => {
          if (cameraModalLado) {
            aplicarFotoLado(cameraModalLado, foto);
          }
        }}
      />
    </SafeAreaView>
  );
}

export default function App() {
  return (
    <SafeAreaProvider>
      <MainScreen />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  scrollContent: {
    padding: 16,
    paddingBottom: 36,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 12,
  },
  headerTextBlock: {
    flex: 1,
    gap: 2,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: '#0F172A',
  },
  subtitle: {
    fontSize: 14,
    color: '#475569',
  },
  settingsButton: {
    padding: 10,
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
  },
  statusBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  statusLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  switchServerPill: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1,
    borderColor: '#99F6E4',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 999,
  },
  switchServerText: {
    fontSize: 12,
    fontWeight: '700',
    color: '#0F766E',
  },
  statusDot: {
    width: 9,
    height: 9,
    borderRadius: 999,
  },
  statusText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    padding: 14,
    gap: 12,
  },
  tabRow: {
    flexDirection: 'row',
    backgroundColor: '#F1F5F9',
    borderRadius: 10,
    padding: 4,
    gap: 4,
  },
  tab: {
    flex: 0.9,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    paddingVertical: 9,
    paddingHorizontal: 6,
    borderRadius: 8,
  },
  tabMerge: {
    flex: 1.45,
  },
  tabActive: {
    backgroundColor: '#FFFFFF',
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 3,
    elevation: 1,
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#64748B',
  },
  tabTextActive: {
    color: '#0F766E',
  },
  sourceBody: {
    gap: 12,
  },
  placeholderBox: {
    height: 170,
    borderRadius: 12,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: '#CBD5E1',
    backgroundColor: '#F8FAFC',
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 24,
    gap: 8,
  },
  placeholderText: {
    fontSize: 13,
    color: '#64748B',
    textAlign: 'center',
  },
  previewWrapper: {
    gap: 8,
  },
  previewImageBox: {
    position: 'relative',
    borderRadius: 12,
    overflow: 'hidden',
  },
  previewImage: {
    width: '100%',
    height: 220,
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
  heatmapMissingText: {
    fontSize: 12,
    color: '#B45309',
  },
  heatmapBadge: {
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
  heatmapBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '700',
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
  previewFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  previewMeta: {
    fontSize: 12,
    color: '#64748B',
  },
  clearLink: {
    fontSize: 13,
    fontWeight: '700',
    color: '#DC2626',
  },
  optimizingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optimizingText: {
    fontSize: 13,
    color: '#0F766E',
  },
  captureActions: {
    flexDirection: 'row',
    gap: 10,
  },
  captureBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 12,
    borderRadius: 12,
  },
  captureBtnPrimary: {
    backgroundColor: '#0F766E',
  },
  captureBtnPrimaryText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  captureBtnSecondary: {
    backgroundColor: '#F0FDFA',
    borderWidth: 1.5,
    borderColor: '#99F6E4',
  },
  captureBtnSecondaryText: {
    color: '#0F766E',
    fontSize: 14,
    fontWeight: '700',
  },
  inputLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: '#334155',
  },
  urlInput: {
    borderWidth: 1.5,
    borderColor: '#CBD5E1',
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 11,
    fontSize: 14,
    color: '#0F172A',
    backgroundColor: '#F8FAFC',
  },
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: '#0F172A',
  },
  modeRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modePill: {
    flex: 1,
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    paddingVertical: 10,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 2,
  },
  modePillActive: {
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
  },
  modeLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#334155',
  },
  modeLabelActive: {
    color: '#0F766E',
  },
  modeHint: {
    fontSize: 11,
    color: '#64748B',
  },
  modeHintActive: {
    color: '#0F766E',
  },
  analyzeButton: {
    backgroundColor: '#0F172A',
    borderRadius: 14,
    paddingVertical: 15,
    alignItems: 'center',
    justifyContent: 'center',
  },
  analyzeButtonDisabled: {
    backgroundColor: '#94A3B8',
  },
  analyzingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  analyzeButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '700',
  },
  coldStartHint: {
    fontSize: 12,
    color: '#64748B',
    textAlign: 'center',
    marginTop: -6,
  },
  errorBox: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 12,
    padding: 12,
  },
  errorText: {
    flex: 1,
    fontSize: 13,
    color: '#991B1B',
    lineHeight: 19,
  },
});
