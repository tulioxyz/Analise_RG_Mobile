import React, { useState, useEffect } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { DEFAULT_LOCAL_URL, PRODUCAO_URL } from '../services/api';

export type AmbienteServidor = 'producao' | 'local';

interface ServerSettingsModalProps {
  visible: boolean;
  ambiente: AmbienteServidor;
  localUrl: string;
  onClose: () => void;
  onSave: (ambiente: AmbienteServidor, localUrl: string) => void;
}

export function ServerSettingsModal({
  visible,
  ambiente,
  localUrl,
  onClose,
  onSave,
}: ServerSettingsModalProps) {
  const [selectedEnv, setSelectedEnv] = useState<AmbienteServidor>(ambiente);
  const [draftLocalUrl, setDraftLocalUrl] = useState(localUrl);

  useEffect(() => {
    if (visible) {
      setSelectedEnv(ambiente);
      setDraftLocalUrl(localUrl);
    }
  }, [visible, ambiente, localUrl]);

  const handleSave = () => {
    const cleanUrl = draftLocalUrl.trim() || DEFAULT_LOCAL_URL;
    onSave(selectedEnv, cleanUrl);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="fade"
      onRequestClose={onClose}
    >
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <View style={styles.header}>
            <Text style={styles.title}>Servidor da API</Text>
            <TouchableOpacity onPress={onClose} hitSlop={10}>
              <Ionicons name="close" size={22} color="#64748B" />
            </TouchableOpacity>
          </View>

          <TouchableOpacity
            style={[
              styles.option,
              selectedEnv === 'producao' && styles.optionActive,
            ]}
            onPress={() => setSelectedEnv('producao')}
          >
            <View style={styles.optionHeader}>
              <Ionicons
                name={
                  selectedEnv === 'producao'
                    ? 'radio-button-on'
                    : 'radio-button-off'
                }
                size={20}
                color={selectedEnv === 'producao' ? '#0F766E' : '#94A3B8'}
              />
              <Text style={styles.optionTitle}>Produção (Render)</Text>
            </View>
            <Text style={styles.optionUrl}>{PRODUCAO_URL}</Text>
          </TouchableOpacity>

          <TouchableOpacity
            style={[
              styles.option,
              selectedEnv === 'local' && styles.optionActive,
            ]}
            onPress={() => setSelectedEnv('local')}
          >
            <View style={styles.optionHeader}>
              <Ionicons
                name={
                  selectedEnv === 'local'
                    ? 'radio-button-on'
                    : 'radio-button-off'
                }
                size={20}
                color={selectedEnv === 'local' ? '#0F766E' : '#94A3B8'}
              />
              <Text style={styles.optionTitle}>Desenvolvimento Local (Wi-Fi)</Text>
            </View>
            <Text style={styles.optionHint}>
              Use o IP local do PC na mesma rede Wi-Fi (porta 8000).
            </Text>
            <TextInput
              style={styles.input}
              value={draftLocalUrl}
              onChangeText={(text) => {
                setSelectedEnv('local');
                setDraftLocalUrl(text);
              }}
              onFocus={() => setSelectedEnv('local')}
              placeholder={DEFAULT_LOCAL_URL}
              autoCapitalize="none"
              autoCorrect={false}
              keyboardType="url"
            />
          </TouchableOpacity>

          <TouchableOpacity style={styles.saveButton} onPress={handleSave}>
            <Text style={styles.saveButtonText}>Aplicar e testar conexão</Text>
          </TouchableOpacity>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.5)',
    justifyContent: 'center',
    padding: 20,
  },
  sheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 18,
    gap: 14,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  title: {
    fontSize: 18,
    fontWeight: '700',
    color: '#0F172A',
  },
  option: {
    borderWidth: 1.5,
    borderColor: '#E2E8F0',
    borderRadius: 12,
    padding: 12,
    gap: 6,
  },
  optionActive: {
    borderColor: '#0F766E',
    backgroundColor: '#F0FDFA',
  },
  optionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  optionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: '#0F172A',
  },
  optionUrl: {
    fontSize: 13,
    color: '#475569',
    marginLeft: 28,
  },
  optionHint: {
    fontSize: 12,
    color: '#64748B',
    marginLeft: 28,
  },
  input: {
    marginLeft: 28,
    marginTop: 4,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 8,
    fontSize: 14,
    backgroundColor: '#FFFFFF',
    color: '#0F172A',
  },
  saveButton: {
    backgroundColor: '#0F766E',
    borderRadius: 12,
    paddingVertical: 13,
    alignItems: 'center',
    marginTop: 4,
  },
  saveButtonText: {
    color: '#FFFFFF',
    fontSize: 15,
    fontWeight: '700',
  },
});
