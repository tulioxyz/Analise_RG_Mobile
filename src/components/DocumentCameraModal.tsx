import React, { useRef, useState } from 'react';
import {
  ActivityIndicator,
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import * as ImageManipulator from 'expo-image-manipulator';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { FotoSelecionada } from './MergeDocumentSection';

interface DocumentCameraModalProps {
  visible: boolean;
  lado: 'frente' | 'verso';
  onClose: () => void;
  onCapture: (foto: FotoSelecionada) => void;
}

interface LayoutBox {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function DocumentCameraModal({
  visible,
  lado,
  onClose,
  onCapture,
}: DocumentCameraModalProps) {
  const cameraRef = useRef<CameraView>(null);
  const [permission, requestPermission] = useCameraPermissions();
  const [torch, setTorch] = useState(false);
  const [capturando, setCapturando] = useState(false);

  const [cameraSize, setCameraSize] = useState({ width: 0, height: 0 });
  const [middleRowY, setMiddleRowY] = useState(0);
  const [frameBox, setFrameBox] = useState<LayoutBox | null>(null);

  const handleTakePhoto = async () => {
    if (!cameraRef.current || capturando) return;

    setCapturando(true);
    try {
      const photo = await cameraRef.current.takePictureAsync({
        quality: 0.9,
      });

      if (!photo) {
        return;
      }

      // Garante que a rotação EXIF já esteja aplicada antes de calcular o recorte
      const normalized = await ImageManipulator.manipulateAsync(
        photo.uri,
        [],
        {
          compress: 1,
          format: ImageManipulator.SaveFormat.JPEG,
        }
      );

      if (
        cameraSize.width > 0 &&
        cameraSize.height > 0 &&
        frameBox &&
        frameBox.width > 0 &&
        frameBox.height > 0
      ) {
        const frameX = frameBox.x;
        const frameY = middleRowY + frameBox.y;

        // CameraView usa modo cover; calcula escala e deslocamento reais
        const scale = Math.max(
          cameraSize.width / normalized.width,
          cameraSize.height / normalized.height
        );
        const displayedWidth = normalized.width * scale;
        const displayedHeight = normalized.height * scale;
        const offsetX = (displayedWidth - cameraSize.width) / 2;
        const offsetY = (displayedHeight - cameraSize.height) / 2;

        const originX = Math.max(0, Math.round((frameX + offsetX) / scale));
        const originY = Math.max(0, Math.round((frameY + offsetY) / scale));
        const cropWidth = Math.min(
          normalized.width - originX,
          Math.round(frameBox.width / scale)
        );
        const cropHeight = Math.min(
          normalized.height - originY,
          Math.round(frameBox.height / scale)
        );

        if (cropWidth > 40 && cropHeight > 40) {
          const cropped = await ImageManipulator.manipulateAsync(
            normalized.uri,
            [
              {
                crop: {
                  originX,
                  originY,
                  width: cropWidth,
                  height: cropHeight,
                },
              },
            ],
            {
              compress: 0.88,
              format: ImageManipulator.SaveFormat.JPEG,
            }
          );

          onCapture({
            uri: cropped.uri,
            width: cropped.width,
            height: cropped.height,
          });
          setTorch(false);
          onClose();
          return;
        }
      }

      onCapture({
        uri: normalized.uri,
        width: normalized.width,
        height: normalized.height,
      });
      setTorch(false);
      onClose();
    } finally {
      setCapturando(false);
    }
  };

  const handleClose = () => {
    setTorch(false);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      onRequestClose={handleClose}
      statusBarTranslucent
    >
      <View style={styles.root}>
        {!permission ? (
          <View style={styles.permissionBox}>
            <ActivityIndicator size="large" color="#14B8A6" />
          </View>
        ) : !permission.granted ? (
          <SafeAreaView style={styles.permissionBox}>
            <Ionicons name="camera-outline" size={48} color="#94A3B8" />
            <Text style={styles.permissionTitle}>
              Permissão de câmera necessária
            </Text>
            <Text style={styles.permissionText}>
              Precisamos acessar sua câmera para você enquadrar e fotografar o
              documento.
            </Text>
            <TouchableOpacity
              style={styles.permissionBtn}
              onPress={requestPermission}
            >
              <Text style={styles.permissionBtnText}>Permitir Câmera</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={handleClose}
            >
              <Text style={styles.cancelBtnText}>Cancelar</Text>
            </TouchableOpacity>
          </SafeAreaView>
        ) : (
          <View
            style={styles.cameraContainer}
            onLayout={(e) => {
              const { width, height } = e.nativeEvent.layout;
              setCameraSize({ width, height });
            }}
          >
            <CameraView
              ref={cameraRef}
              style={styles.cameraFill}
              facing="back"
              enableTorch={torch}
            />

            {/* Máscara escura ao redor da moldura */}
            <View style={styles.overlayRoot} pointerEvents="box-none">
              <View style={styles.maskTop}>
                <SafeAreaView style={styles.topBar} edges={['top']}>
                  <TouchableOpacity
                    style={styles.iconCircle}
                    onPress={handleClose}
                  >
                    <Ionicons name="close" size={24} color="#FFFFFF" />
                  </TouchableOpacity>

                  <View style={styles.titlePill}>
                    <Text style={styles.titleText}>
                      {lado === 'frente' ? 'Frente do RG' : 'Verso do RG'}
                    </Text>
                  </View>

                  <TouchableOpacity
                    style={styles.iconCircle}
                    onPress={() => setTorch((prev) => !prev)}
                  >
                    <Ionicons
                      name={torch ? 'flash' : 'flash-off'}
                      size={22}
                      color={torch ? '#FACC15' : '#FFFFFF'}
                    />
                  </TouchableOpacity>
                </SafeAreaView>
              </View>

              <View
                style={styles.middleRow}
                onLayout={(e) => setMiddleRowY(e.nativeEvent.layout.y)}
              >
                <View style={styles.maskSide} />
                <View
                  style={styles.guideFrame}
                  onLayout={(e) => setFrameBox(e.nativeEvent.layout)}
                >
                  <View style={[styles.corner, styles.cornerTL]} />
                  <View style={[styles.corner, styles.cornerTR]} />
                  <View style={[styles.corner, styles.cornerBL]} />
                  <View style={[styles.corner, styles.cornerBR]} />
                </View>
                <View style={styles.maskSide} />
              </View>

              <View style={styles.maskBottom}>
                <Text style={styles.instructionText}>
                  Encaixe {lado === 'frente' ? 'a frente' : 'o verso'} do
                  documento dentro da moldura
                </Text>

                <SafeAreaView edges={['bottom']} style={styles.shutterWrap}>
                  <TouchableOpacity
                    style={styles.shutterOuter}
                    onPress={handleTakePhoto}
                    disabled={capturando}
                    activeOpacity={0.8}
                  >
                    <View style={styles.shutterInner}>
                      {capturando && (
                        <ActivityIndicator size="small" color="#0F766E" />
                      )}
                    </View>
                  </TouchableOpacity>
                </SafeAreaView>
              </View>
            </View>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: '#000000',
  },
  permissionBox: {
    flex: 1,
    backgroundColor: '#0F172A',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 28,
    gap: 14,
  },
  permissionTitle: {
    fontSize: 19,
    fontWeight: '800',
    color: '#FFFFFF',
    textAlign: 'center',
  },
  permissionText: {
    fontSize: 14,
    color: '#CBD5E1',
    textAlign: 'center',
    lineHeight: 20,
  },
  permissionBtn: {
    backgroundColor: '#0F766E',
    paddingHorizontal: 24,
    paddingVertical: 13,
    borderRadius: 12,
    marginTop: 6,
  },
  permissionBtnText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
  cancelBtn: {
    paddingVertical: 10,
    paddingHorizontal: 18,
  },
  cancelBtnText: {
    color: '#94A3B8',
    fontSize: 14,
    fontWeight: '600',
  },
  cameraContainer: {
    flex: 1,
    position: 'relative',
  },
  cameraFill: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
  },
  overlayRoot: {
    flex: 1,
  },
  maskTop: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingTop: 10,
  },
  iconCircle: {
    width: 42,
    height: 42,
    borderRadius: 999,
    backgroundColor: 'rgba(15, 23, 42, 0.65)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  titlePill: {
    backgroundColor: 'rgba(15, 23, 42, 0.72)',
    paddingHorizontal: 14,
    paddingVertical: 7,
    borderRadius: 999,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  middleRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  maskSide: {
    width: 22,
    alignSelf: 'stretch',
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
  },
  guideFrame: {
    flex: 1,
    aspectRatio: 1.58,
    borderWidth: 1.5,
    borderColor: 'rgba(255, 255, 255, 0.45)',
    position: 'relative',
  },
  corner: {
    position: 'absolute',
    width: 24,
    height: 24,
    borderColor: '#2DD4BF',
    borderWidth: 3.5,
  },
  cornerTL: {
    top: -2,
    left: -2,
    borderRightWidth: 0,
    borderBottomWidth: 0,
  },
  cornerTR: {
    top: -2,
    right: -2,
    borderLeftWidth: 0,
    borderBottomWidth: 0,
  },
  cornerBL: {
    bottom: -2,
    left: -2,
    borderRightWidth: 0,
    borderTopWidth: 0,
  },
  cornerBR: {
    bottom: -2,
    right: -2,
    borderLeftWidth: 0,
    borderTopWidth: 0,
  },
  maskBottom: {
    flex: 1.2,
    backgroundColor: 'rgba(0, 0, 0, 0.58)',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: 20,
    paddingBottom: 18,
    paddingHorizontal: 24,
  },
  instructionText: {
    color: '#F8FAFC',
    fontSize: 14,
    fontWeight: '600',
    textAlign: 'center',
  },
  shutterWrap: {
    alignItems: 'center',
  },
  shutterOuter: {
    width: 74,
    height: 74,
    borderRadius: 999,
    borderWidth: 4,
    borderColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
  },
  shutterInner: {
    width: 58,
    height: 58,
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
