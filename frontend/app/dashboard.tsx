import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import AppHeader from './components/AppHeader';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function DashboardScreen() {
  const [stats, setStats] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [userRole, setUserRole] = useState('');
  const [username, setUsername] = useState('');
  const router = useRouter();

  useEffect(() => {
    loadUserData();
  }, []);

  useEffect(() => {
    if (userRole === 'admin') {
      fetchStats();
    } else if (userRole) {
      setLoading(false);
    }
  }, [userRole]);

  const loadUserData = async () => {
    const role = await AsyncStorage.getItem('user_role');
    const user = await AsyncStorage.getItem('username');
    setUserRole(role || '');
    setUsername(user || '');
  };

  const fetchStats = async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        router.replace('/');
        return;
      }

      const response = await fetch(`${BACKEND_URL}/api/dashboard/stats`, {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      if (!response.ok) {
        throw new Error('Failed to fetch stats');
      }

      const data = await response.json();
      setStats(data);
    } catch (error) {
      console.error('Error fetching stats:', error);
      Alert.alert('Error', 'Failed to load dashboard data');
    } finally {
      setLoading(false);
    }
  };

  const handleLogout = async () => {
    await AsyncStorage.clear();
    router.replace('/');
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <AppHeader />
      <ScrollView style={styles.scrollContainer}>
      <View style={styles.header}>
        <View>
          <Text style={styles.headerTitle}>Dashboard</Text>
          <Text style={styles.headerSubtitle}>
            {username} ({userRole})
          </Text>
        </View>
        <TouchableOpacity style={styles.logoutButton} onPress={handleLogout}>
          <Text style={styles.logoutText}>Logout</Text>
        </TouchableOpacity>
      </View>

      {/* Quick Actions - Always at top for inventory/sales users */}
      <View style={styles.navigation}>
        <Text style={styles.navigationTitle}>Quick Actions</Text>

        {userRole === 'inventory' && (
          <>
            <TouchableOpacity
              style={styles.navButton}
              onPress={() => router.push('/inventory')}
            >
              <Text style={styles.navButtonText}>Manage Inventory</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.navButton}
              onPress={() => router.push('/reports')}
            >
              <Text style={styles.navButtonText}>View Reports</Text>
            </TouchableOpacity>
          </>
        )}

        {userRole === 'sales' && (
          <>
            <TouchableOpacity
              style={styles.navButton}
              onPress={() => router.push('/sales')}
            >
              <Text style={styles.navButtonText}>Record Sales</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.navButton}
              onPress={() => router.push('/reports')}
            >
              <Text style={styles.navButtonText}>View Reports</Text>
            </TouchableOpacity>
          </>
        )}

        {userRole === 'admin' && (
          <>
            <TouchableOpacity
              style={styles.navButton}
              onPress={() => router.push('/admin')}
            >
              <Text style={styles.navButtonText}>Admin Panel</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={styles.navButton}
              onPress={() => router.push('/reports')}
            >
              <Text style={styles.navButtonText}>View Reports</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.navButton, styles.navButtonSecondary]}
              onPress={() => router.push('/settings')}
            >
              <Text style={styles.navButtonText}>Settings</Text>
            </TouchableOpacity>
          </>
        )}
      </View>

      {/* Stats - Only for Admin */}
      {userRole === 'admin' && (
        <View style={styles.statsContainer}>
          <Text style={styles.sectionTitle}>Overview</Text>
          
          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Inventory Items</Text>
            <Text style={styles.statValue}>{stats?.total_inventory_items || 0}</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Today's Sales</Text>
            <Text style={styles.statValue}>RM {stats?.today_sales?.toFixed(2) || '0.00'}</Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Sales</Text>
            <Text style={styles.statValue}>
              RM {stats?.total_sales_from_start?.toFixed(2) || '0.00'}
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Today's Profit</Text>
            <Text style={[styles.statValue, styles.profitValue]}>
              RM {stats?.today_profit?.toFixed(2) || '0.00'}
            </Text>
          </View>

          <View style={styles.statCard}>
            <Text style={styles.statLabel}>Total Profit</Text>
            <Text style={[styles.statValue, styles.profitValue]}>
              RM {stats?.total_profit_from_start?.toFixed(2) || '0.00'}
            </Text>
          </View>
        </View>
      )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
  },
  scrollContainer: {
    flex: 1,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: '#f5f5f5',
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: 24,
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  headerSubtitle: {
    fontSize: 14,
    color: '#7f8c8d',
    marginTop: 4,
  },
  logoutButton: {
    backgroundColor: '#e74c3c',
    paddingHorizontal: 16,
    paddingVertical: 8,
    borderRadius: 8,
  },
  logoutText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  navigation: {
    padding: 16,
  },
  navigationTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 16,
  },
  navButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 12,
  },
  navButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  navButtonSecondary: {
    backgroundColor: '#7f8c8d',
  },
  statsContainer: {
    padding: 16,
    paddingTop: 0,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 16,
  },
  statCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.1,
    shadowRadius: 4,
    elevation: 3,
  },
  statLabel: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 8,
  },
  statValue: {
    fontSize: 28,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  profitValue: {
    color: '#4CAF50',
  },
});
