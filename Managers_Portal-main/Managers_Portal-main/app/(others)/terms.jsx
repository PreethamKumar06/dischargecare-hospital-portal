import React, { useState, useEffect, useCallback } from "react";
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  useWindowDimensions, 
  useColorScheme, 
  Platform
} from "react-native";
import NetInfo from "@react-native-community/netinfo";
import { Ionicons } from "@expo/vector-icons";
import { StatusBar } from "expo-status-bar"; 
import { themes } from "../../constants/themes";

import Loading from "../components/loading"; 
import NoInternet from "../components/nointernet";

const TermsPage = () => {
  const { width } = useWindowDimensions();
  const colorScheme = useColorScheme();
  const theme = themes[colorScheme] ?? themes.light;

  const [isOnline, setIsOnline] = useState(null);

  // --- Internet Verification Logic ---
  const checkweb = async () => {
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 3000);
    try {
      await fetch("https://8.8.8.8", { 
        mode: 'no-cors', 
        cache: 'no-store', 
        signal: controller.signal 
      });
      return true;
    } catch (error) {
      return false;
    } finally {
      clearTimeout(timeoutId);
    }
  };

  const checkConnection = useCallback(async () => {
    const state = await NetInfo.fetch();
    let status = state.isConnected === true;
    if (status) status = await checkweb();
    setIsOnline(status);
  }, []);

  useEffect(() => {
    checkConnection();
    const unsubscribe = NetInfo.addEventListener(async (state) => {
      let online = state.isConnected === true;
      if (online) online = await checkweb();
      setIsOnline(online);
    });
    return () => unsubscribe();
  }, [checkConnection]);

  // Responsive Scaling
  const titleSize = width > 600 ? 32 : 26;
  const pointTitleSize = width > 600 ? 20 : 17;

  if (isOnline === null) return <Loading />;
  if (isOnline === false) return <NoInternet checkConnection={checkConnection} />;

  const termsPoints = [
    { id: 1, title: "Constant Monitoring", desc: "We monitor every action taken within this panel. All IP addresses and timestamps are recorded for audit purposes." },
    { id: 2, title: "Strict Usage Policy", desc: "This app is for official medical management only. Any misuse or fake data entry is strictly prohibited." },
    { id: 3, title: "Penalties & Punishment", desc: "Managers found misusing this system will be banned and penalized per hospital and company policy." },
    { id: 4, title: "Data Privacy", desc: "Do not share doctor or patient details outside of this application. Data theft is a serious legal offense." },
    { id: 5, title: "Accurate Reporting", desc: "You are responsible for the accuracy of the doctors and patients you add. False info leads to legal action." },
    { id: 6, title: "Device Security", desc: "Always log out when finished. We are not responsible for data leaks originating from unlocked devices." },
    { id: 7, title: "No Account Sharing", desc: "Sharing credentials is a security violation. Each manager must use their own unique ID." },
    { id: 8, title: "System Integrity", desc: "Hacking, scraping, or reverse-engineering attempts will result in immediate termination of access." },
    { id: 9, title: "Zero Tolerance for Fraud", desc: "Creating 'ghost' accounts or falsifying medical records is punishable by law." },
    { id: 10, title: "Audit Cooperation", desc: "Managers must cooperate with audits and explain any unusual activity recorded under their account." },
    { id: 11, title: "Right to Terminate", desc: "We reserve the right to revoke access at any time without prior notice if policy violations are detected." },
  ];

  return (
    <View style={[styles.container, { backgroundColor: theme.background }]}>
      <StatusBar style={colorScheme === 'dark' ? 'light' : 'dark'} />

      <View style={[
        styles.header, 
        { 
          backgroundColor: theme.card, 
          borderBottomColor: theme.border 
        }
      ]}>
        <Text style={[styles.headerTitle, { color: theme.text, fontSize: titleSize }]}>
          Terms & Policy
        </Text>
        <Text style={[styles.headerSubtitle, { color: theme.subText }]}>
          Management Compliance Guidelines
        </Text>
      </View>

      <ScrollView 
        style={styles.scrollArea} 
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 60, paddingTop: 10 }}
      >
        {termsPoints.map((point) => (
          <View key={point.id} style={[styles.pointBox, { borderBottomColor: theme.border }]}>
            <View style={styles.titleRow}>
              <View style={[styles.iconCircle, { backgroundColor: theme.primary + '15' }]}>
                <Ionicons name="shield-checkmark" size={18} color={theme.primary} />
              </View>
              <Text style={[styles.pointTitle, { color: theme.text, fontSize: pointTitleSize }]}>
                {point.title}
              </Text>
            </View>
            <Text style={[styles.pointDescription, { color: theme.subText }]}>
              {point.desc}
            </Text>
          </View>
        ))}

        <View style={styles.footer}>
           <Text style={[styles.footerText, { color: theme.subText }]}>
             Last Updated: February 2026
           </Text>
           <Text style={[styles.footerText, { color: theme.subText }]}>
             Version 2.4.0 (Stable)
           </Text>
        </View>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1 },
  header: {
    paddingTop: Platform.OS === 'ios' ? 60 : 50,
    paddingHorizontal: 25,
    paddingBottom: 20,
    borderBottomWidth: 1,
  },
  headerTitle: { fontWeight: "900", letterSpacing: -0.5 },
  headerSubtitle: { fontSize: 14, fontWeight: "600", marginTop: 4 },
  scrollArea: { flex: 1, paddingHorizontal: 20 },
  pointBox: {
    paddingVertical: 22,
    borderBottomWidth: 1,
  },
  titleRow: { flexDirection: 'row', alignItems: 'center', marginBottom: 10 },
  iconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 12
  },
  pointTitle: { fontWeight: "800" },
  pointDescription: { fontSize: 15, lineHeight: 24, paddingLeft: 44 },
  footer: {
    marginTop: 40,
    alignItems: 'center',
    paddingBottom: 20
  },
  footerText: {
    fontSize: 12,
    fontWeight: '600',
    opacity: 0.6,
    marginBottom: 4
  }
});

export default TermsPage;