import React from 'react';
import { View, Image, StyleSheet } from 'react-native';

const LOGO_URL = 'https://customer-assets.emergentagent.com/job_6497ca78-5ad3-4dd4-b009-cb0e4980b17e/artifacts/z49fwjv8_trans-utshahi-logo.png';

export default function AppHeader() {
  return (
    <View style={styles.headerContainer}>
      <Image
        source={{ uri: LOGO_URL }}
        style={styles.logo}
        resizeMode="contain"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  headerContainer: {
    backgroundColor: '#000',
    paddingVertical: 12,
    paddingHorizontal: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: {
    width: 150,
    height: 50,
  },
});
