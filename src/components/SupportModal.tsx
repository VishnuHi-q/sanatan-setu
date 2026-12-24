import React, { useState } from 'react';
import {
  Modal,
  Pressable,
  View,
  Text,
  TouchableOpacity,
  ScrollView,
  StyleSheet,
  Linking,
} from 'react-native';
import {
  X,
  Phone,
  MessageCircle,
  Mail,
  Clock,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  ShieldCheck,
} from 'lucide-react-native';
import { useAppSettings } from '../context/AppSettingsContext';
import {
  SUPPORT_CONFIG,
  SUPPORT_FAQS,
  buildSupportWhatsAppUrl,
  getSupportDigits,
} from '../lib/supportConfig';

export interface SupportModalProps {
  visible: boolean;
  onClose: () => void;
  role: 'devotee' | 'priest';
  userId?: string | null;
  bookingId?: string | null;
}

export function SupportModal({
  visible,
  onClose,
  role,
  userId,
  bookingId,
}: SupportModalProps) {
  const { theme, language } = useAppSettings();
  const isHi = language === 'hi';

  const [openFaqIdx, setOpenFaqIdx] = useState<number | null>(0);
  const [notice, setNotice] = useState<string | null>(null);

  const phoneRaw = SUPPORT_CONFIG.phone.trim();
  const phoneDigits = getSupportDigits(phoneRaw);
  const telUrl = phoneDigits
    ? `tel:${phoneRaw.startsWith('+') ? '+' : ''}${phoneDigits}`
    : null;

  const waUrl = buildSupportWhatsAppUrl({
    role,
    userId,
    bookingId,
  });

  const emailAddress = SUPPORT_CONFIG.email.trim();
  const emailUrl = emailAddress
    ? `mailto:${emailAddress}?subject=${encodeURIComponent(
        `Sanatan Setu Support (${role === 'priest' ? 'Acharya' : 'Devotee'})${
          bookingId ? ` - #${bookingId.slice(0, 8)}` : ''
        }`
      )}`
    : null;

  const handleOpen = async (
    url: string | null,
    missingMsgEn: string,
    missingMsgHi: string
  ) => {
    setNotice(null);
    if (!url) {
      setNotice(isHi ? missingMsgHi : missingMsgEn);
      return;
    }
    try {
      await Linking.openURL(url);
    } catch {
      setNotice(
        isHi
          ? 'इस डिवाइस पर यह संपर्क ऐप नहीं खुल सका।'
          : 'Could not open that contact app on this device.'
      );
    }
  };

  const handleClose = () => {
    setNotice(null);
    onClose();
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={handleClose}
    >
      <Pressable style={styles.backdrop} onPress={handleClose}>
        <Pressable
          style={[
            styles.sheet,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
          onPress={(e) => e.stopPropagation()}
        >
          <View style={[styles.header, { borderBottomColor: theme.border }]}>
            <View style={{ flex: 1, paddingRight: 12 }}>
              <Text style={[styles.title, { color: theme.text }]}>
                {isHi ? 'सहायता और हेल्पलाइन' : 'Help & Support'}
              </Text>
              <View style={styles.hoursRow}>
                <Clock size={12} color={theme.textMuted} />
                <Text style={[styles.hoursText, { color: theme.textMuted }]}>
                  {isHi ? SUPPORT_CONFIG.hoursHi : SUPPORT_CONFIG.hoursEn}
                </Text>
              </View>
            </View>
            <TouchableOpacity
              onPress={handleClose}
              style={[
                styles.closeBtn,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
              ]}
            >
              <X size={18} color={theme.text} />
            </TouchableOpacity>
          </View>

          <ScrollView
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.body}
          >
            {/* Role / Reference Strip */}
            <View
              style={[
                styles.metaCard,
                { backgroundColor: theme.surfaceSubtle, borderColor: theme.border },
              ]}
            >
              <ShieldCheck size={16} color={theme.success} />
              <Text style={[styles.metaText, { color: theme.textMuted }]}>
                {isHi ? 'प्रकार:' : 'Role:'}{' '}
                <Text style={{ color: theme.text, fontWeight: '700' }}>
                  {role === 'priest'
                    ? isHi
                      ? 'आचार्य'
                      : 'Acharya'
                    : isHi
                    ? 'भक्त'
                    : 'Devotee'}
                </Text>
                {bookingId
                  ? `  •  #${bookingId.slice(0, 8)}`
                  : userId
                  ? `  •  ID: ${userId.slice(0, 8)}`
                  : ''}
              </Text>
            </View>

            {/* Direct Contact Actions */}
            <Text style={[styles.sectionLabel, { color: theme.text }]}>
              {isHi ? 'सीधे संपर्क करें' : 'Contact Our Team'}
            </Text>

            <View style={styles.actionStack}>
              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  handleOpen(
                    telUrl,
                    'Helpline number is not configured yet (set EXPO_PUBLIC_SUPPORT_PHONE).',
                    'हेल्पलाइन नंबर अभी सेट नहीं किया गया है।'
                  )
                }
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: telUrl ? theme.primary : theme.surfaceSubtle,
                    borderColor: telUrl ? theme.primary : theme.border,
                  },
                ]}
              >
                <Phone
                  size={17}
                  color={telUrl ? theme.onPrimary : theme.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text
                    style={[
                      styles.actionTitle,
                      { color: telUrl ? theme.onPrimary : theme.text },
                    ]}
                  >
                    {isHi ? 'हेल्पलाइन पर कॉल करें' : 'Call Helpline'}
                  </Text>
                  <Text
                    style={[
                      styles.actionSub,
                      {
                        color: telUrl
                          ? theme.onPrimary
                          : theme.textMuted,
                        opacity: telUrl ? 0.9 : 1,
                      },
                    ]}
                  >
                    {phoneRaw || (isHi ? 'जल्द उपलब्ध' : 'Configure in .env')}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  handleOpen(
                    waUrl,
                    'WhatsApp support is not configured yet (set EXPO_PUBLIC_SUPPORT_WHATSAPP).',
                    'व्हाट्सएप सहायता अभी सेट नहीं की गई है।'
                  )
                }
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              >
                <MessageCircle
                  size={17}
                  color={waUrl ? theme.success : theme.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: theme.text }]}>
                    {isHi ? 'व्हाट्सएप सहायता' : 'WhatsApp Support'}
                  </Text>
                  <Text style={[styles.actionSub, { color: theme.textMuted }]}>
                    {waUrl
                      ? isHi
                        ? 'संदेश में आपकी बुकिंग/आईडी पहले से भरी होगी'
                        : 'Pre-filled with your role and reference ID'
                      : isHi
                      ? 'जल्द उपलब्ध'
                      : 'Configure in .env'}
                  </Text>
                </View>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.85}
                onPress={() =>
                  handleOpen(
                    emailUrl,
                    'Support email is not configured yet (set EXPO_PUBLIC_SUPPORT_EMAIL).',
                    'सहायता ईमेल अभी सेट नहीं किया गया है।'
                  )
                }
                style={[
                  styles.actionBtn,
                  {
                    backgroundColor: theme.surfaceSubtle,
                    borderColor: theme.border,
                  },
                ]}
              >
                <Mail
                  size={17}
                  color={emailUrl ? theme.primary : theme.textMuted}
                />
                <View style={{ flex: 1 }}>
                  <Text style={[styles.actionTitle, { color: theme.text }]}>
                    {isHi ? 'ईमेल भेजें' : 'Email Support'}
                  </Text>
                  <Text style={[styles.actionSub, { color: theme.textMuted }]}>
                    {emailAddress || (isHi ? 'जल्द उपलब्ध' : 'Configure in .env')}
                  </Text>
                </View>
              </TouchableOpacity>
            </View>

            {notice ? (
              <View
                style={[
                  styles.noticeBox,
                  {
                    backgroundColor: theme.primaryContainer,
                    borderColor: theme.borderActive,
                  },
                ]}
              >
                <AlertCircle size={15} color={theme.onPrimaryContainer} />
                <Text
                  style={[styles.noticeText, { color: theme.onPrimaryContainer }]}
                >
                  {notice}
                </Text>
              </View>
            ) : null}

            {/* FAQs */}
            <Text
              style={[
                styles.sectionLabel,
                { color: theme.text, marginTop: 18 },
              ]}
            >
              {isHi ? 'अक्सर पूछे जाने वाले प्रश्न' : 'Frequently Asked Questions'}
            </Text>

            <View style={styles.faqList}>
              {SUPPORT_FAQS.map((item, idx) => {
                const isOpen = openFaqIdx === idx;
                return (
                  <View
                    key={idx}
                    style={[
                      styles.faqCard,
                      {
                        backgroundColor: theme.surfaceSubtle,
                        borderColor: theme.border,
                      },
                    ]}
                  >
                    <TouchableOpacity
                      activeOpacity={0.8}
                      onPress={() => setOpenFaqIdx(isOpen ? null : idx)}
                      style={styles.faqHeader}
                    >
                      <Text style={[styles.faqQ, { color: theme.text }]}>
                        {isHi ? item.qHi : item.qEn}
                      </Text>
                      {isOpen ? (
                        <ChevronUp size={16} color={theme.textMuted} />
                      ) : (
                        <ChevronDown size={16} color={theme.textMuted} />
                      )}
                    </TouchableOpacity>
                    {isOpen ? (
                      <Text style={[styles.faqA, { color: theme.textMuted }]}>
                        {isHi ? item.aHi : item.aEn}
                      </Text>
                    ) : null}
                  </View>
                );
              })}
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.58)',
    justifyContent: 'flex-end',
  },
  sheet: {
    maxHeight: '86%',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    borderWidth: 1,
    borderBottomWidth: 0,
    overflow: 'hidden',
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 18,
    paddingVertical: 15,
    borderBottomWidth: 1,
  },
  title: { fontSize: 18, fontWeight: '800' },
  hoursRow: { flexDirection: 'row', alignItems: 'center', gap: 5, marginTop: 3 },
  hoursText: { fontSize: 12, fontWeight: '500' },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 18, paddingBottom: 32 },
  metaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
    borderRadius: 12,
    borderWidth: 1,
    marginBottom: 16,
  },
  metaText: { fontSize: 12.5, fontWeight: '500', flex: 1 },
  sectionLabel: { fontSize: 14, fontWeight: '800', marginBottom: 10 },
  actionStack: { gap: 10 },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderRadius: 14,
    borderWidth: 1,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  actionTitle: { fontSize: 14, fontWeight: '800' },
  actionSub: { fontSize: 12, marginTop: 1 },
  noticeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 12,
    borderRadius: 12,
    borderWidth: 1,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  noticeText: { flex: 1, fontSize: 12.5, fontWeight: '600', lineHeight: 17 },
  faqList: { gap: 8 },
  faqCard: { borderRadius: 13, borderWidth: 1, padding: 12 },
  faqHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  faqQ: { flex: 1, fontSize: 13, fontWeight: '700', lineHeight: 18 },
  faqA: { fontSize: 12.5, lineHeight: 18, marginTop: 8 },
});
