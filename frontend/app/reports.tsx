import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  RefreshControl,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter, useFocusEffect } from 'expo-router';
import AppHeader from './components/AppHeader';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

// Auto-refresh interval in milliseconds (10 seconds)
const AUTO_REFRESH_INTERVAL = 10000;

export default function ReportsScreen() {
  const [activeTab, setActiveTab] = useState('inventory');
  const [inventoryReport, setInventoryReport] = useState<any[]>([]);
  const [salesReport, setSalesReport] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const router = useRouter();

  // Fetch reports on mount and when screen comes into focus
  useFocusEffect(
    useCallback(() => {
      fetchReports();
      
      // Set up auto-refresh interval
      const intervalId = setInterval(() => {
        fetchReports(true);
      }, AUTO_REFRESH_INTERVAL);

      // Cleanup on unfocus
      return () => {
        clearInterval(intervalId);
      };
    }, [])
  );

  const fetchReports = async (isAutoRefresh = false) => {
    if (!isAutoRefresh) {
      setRefreshing(true);
    }
    
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        router.replace('/');
        return;
      }

      // Fetch inventory report
      const invResponse = await fetch(`${BACKEND_URL}/api/reports/inventory`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const invData = await invResponse.json();
      setInventoryReport(invData);

      // Fetch sales report
      const salesResponse = await fetch(`${BACKEND_URL}/api/sales/transactions`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const salesData = await salesResponse.json();
      setSalesReport(salesData);
      
      setLastUpdated(new Date());
    } catch (error) {
      console.error('Error fetching reports:', error);
      if (!isAutoRefresh) {
        Alert.alert('Error', 'Failed to load reports');
      }
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = () => {
    fetchReports();
  };

  const getTodaysSales = () => {
    const today = new Date().toDateString();
    return salesReport.filter((sale) => {
      const saleDate = new Date(sale.date_time).toDateString();
      return saleDate === today;
    });
  };

  const formatLastUpdated = () => {
    if (!lastUpdated) return '';
    return lastUpdated.toLocaleTimeString();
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
      <ScrollView 
        style={styles.scrollContainer}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={['#4CAF50']}
            tintColor="#4CAF50"
          />
        }
      >
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <View style={styles.headerRow}>
          <Text style={styles.headerTitle}>Reports</Text>
          <TouchableOpacity onPress={onRefresh} style={styles.refreshButton}>
            <Text style={styles.refreshButtonText}>↻ Refresh</Text>
          </TouchableOpacity>
        </View>
        {lastUpdated && (
          <Text style={styles.lastUpdatedText}>
            Last updated: {formatLastUpdated()} (Auto-refreshes every 10s)
          </Text>
        )}
      </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'inventory' && styles.tabActive]}
          onPress={() => setActiveTab('inventory')}
        >
          <Text style={[styles.tabText, activeTab === 'inventory' && styles.tabTextActive]}>
            Inventory
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'sales' && styles.tabActive]}
          onPress={() => setActiveTab('sales')}
        >
          <Text style={[styles.tabText, activeTab === 'sales' && styles.tabTextActive]}>
            Sales
          </Text>
        </TouchableOpacity>
      </View>

      <View style={styles.content}>
        {activeTab === 'inventory' && (
          <View>
            <Text style={styles.sectionTitle}>Current Inventory Stock</Text>
            {inventoryReport.length === 0 ? (
              <Text style={styles.emptyText}>No inventory data</Text>
            ) : (
              inventoryReport.map((item, index) => (
                <View key={index} style={styles.reportCard}>
                  <View style={styles.reportHeader}>
                    <Text style={styles.reportItemName}>{item.item_name}</Text>
                    <View style={[
                      styles.quantityBadge,
                      item.current_quantity <= 5 ? styles.lowStockBadge : null
                    ]}>
                      <Text style={styles.quantityText}>
                        {item.current_quantity} {item.unit}
                      </Text>
                    </View>
                  </View>
                  <View style={styles.reportDetails}>
                    <Text style={styles.reportDetailText}>Added: {item.total_added}</Text>
                    <Text style={styles.reportDetailText}>Sold: {item.total_sold}</Text>
                  </View>
                  {item.current_quantity <= 5 && (
                    <Text style={styles.lowStockWarning}>⚠️ Low Stock</Text>
                  )}
                </View>
              ))
            )}
          </View>
        )}

        {activeTab === 'sales' && (
          <View>
            <Text style={styles.sectionTitle}>Today's Sales</Text>
            {getTodaysSales().length === 0 ? (
              <Text style={styles.emptyText}>No sales today</Text>
            ) : (
              <View>
                {getTodaysSales().map((sale, index) => (
                  <View key={index} style={styles.reportCard}>
                    <View style={styles.reportHeader}>
                      <Text style={styles.reportItemName}>{sale.item_name}</Text>
                      <Text style={styles.reportValue}>RM {sale.total_amount.toFixed(2)}</Text>
                    </View>
                    <View style={styles.reportDetails}>
                      <Text style={styles.reportDetailText}>
                        {sale.quantity_sold} × RM {sale.price.toFixed(2)}
                      </Text>
                      <Text style={styles.reportDetailText}>
                        {new Date(sale.date_time).toLocaleTimeString()}
                      </Text>
                    </View>
                  </View>
                ))}
                <View style={styles.totalCard}>
                  <Text style={styles.totalLabel}>Total Sales Today:</Text>
                  <Text style={styles.totalValue}>
                    RM {getTodaysSales()
                      .reduce((sum, sale) => sum + sale.total_amount, 0)
                      .toFixed(2)}
                  </Text>
                </View>
              </View>
            )}

            <Text style={styles.sectionTitle}>All Sales History</Text>
            {salesReport.length === 0 ? (
              <Text style={styles.emptyText}>No sales history</Text>
            ) : (
              <View>
                {salesReport.slice(0, 20).map((sale, index) => (
                  <View key={index} style={styles.reportCard}>
                    <View style={styles.reportHeader}>
                      <Text style={styles.reportItemName}>{sale.item_name}</Text>
                      <Text style={styles.reportValue}>RM {sale.total_amount.toFixed(2)}</Text>
                    </View>
                    <View style={styles.reportDetails}>
                      <Text style={styles.reportDetailText}>
                        {sale.quantity_sold} × RM {sale.price.toFixed(2)}
                      </Text>
                      <Text style={styles.reportDetailText}>
                        {new Date(sale.date_time).toLocaleDateString()}
                      </Text>
                    </View>
                  </View>
                ))}
              </View>
            )}
          </View>
        )}
      </View>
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
    backgroundColor: '#fff',
    padding: 24,
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  backButton: {
    marginBottom: 8,
  },
  backText: {
    fontSize: 16,
    color: '#4CAF50',
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  refreshButton: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 6,
  },
  refreshButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  lastUpdatedText: {
    fontSize: 12,
    color: '#7f8c8d',
    marginTop: 8,
  },
  tabs: {
    flexDirection: 'row',
    backgroundColor: '#fff',
    borderBottomWidth: 1,
    borderBottomColor: '#e9ecef',
  },
  tab: {
    flex: 1,
    padding: 16,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: '#4CAF50',
  },
  tabText: {
    fontSize: 14,
    fontWeight: '600',
    color: '#7f8c8d',
  },
  tabTextActive: {
    color: '#4CAF50',
  },
  content: {
    padding: 16,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 16,
    marginTop: 8,
  },
  emptyText: {
    textAlign: 'center',
    color: '#7f8c8d',
    fontSize: 14,
    padding: 20,
  },
  reportCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 8,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  reportHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 8,
  },
  reportItemName: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
    flex: 1,
  },
  reportValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  quantityBadge: {
    backgroundColor: '#4CAF50',
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderRadius: 16,
  },
  lowStockBadge: {
    backgroundColor: '#e74c3c',
  },
  quantityText: {
    color: '#fff',
    fontWeight: '600',
    fontSize: 14,
  },
  reportDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  reportDetailText: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  lowStockWarning: {
    color: '#e74c3c',
    fontSize: 12,
    marginTop: 8,
    fontWeight: '600',
  },
  totalCard: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    padding: 20,
    marginTop: 16,
    marginBottom: 24,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  totalLabel: {
    fontSize: 16,
    fontWeight: '600',
    color: '#fff',
  },
  totalValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#fff',
  },
});
