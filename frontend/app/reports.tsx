import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  Alert,
  TextInput,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

export default function ReportsScreen() {
  const [activeTab, setActiveTab] = useState('inventory');
  const [inventoryReport, setInventoryReport] = useState<any[]>([]);
  const [salesReport, setSalesReport] = useState<any[]>([]);
  const [profitReport, setProfitReport] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [dateRange, setDateRange] = useState({
    start: '',
    end: '',
  });
  const router = useRouter();

  useEffect(() => {
    fetchReports();
  }, []);

  const fetchReports = async () => {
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

      // Fetch profit report
      const profitResponse = await fetch(`${BACKEND_URL}/api/reports/profit`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const profitData = await profitResponse.json();
      setProfitReport(profitData);
    } catch (error) {
      console.error('Error fetching reports:', error);
      Alert.alert('Error', 'Failed to load reports');
    } finally {
      setLoading(false);
    }
  };

  const fetchProfitWithDateRange = async () => {
    if (!dateRange.start || !dateRange.end) {
      Alert.alert('Error', 'Please select both start and end dates');
      return;
    }

    try {
      const token = await AsyncStorage.getItem('auth_token');
      const startDate = new Date(dateRange.start).toISOString();
      const endDate = new Date(dateRange.end).toISOString();

      const response = await fetch(
        `${BACKEND_URL}/api/reports/profit?start_date=${startDate}&end_date=${endDate}`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      const data = await response.json();
      setProfitReport(data);
    } catch (error) {
      console.error('Error fetching profit report:', error);
      Alert.alert('Error', 'Failed to load profit report');
    }
  };

  const getTodaysSales = () => {
    const today = new Date().toDateString();
    return salesReport.filter((sale) => {
      const saleDate = new Date(sale.date_time).toDateString();
      return saleDate === today;
    });
  };

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Reports</Text>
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
        <TouchableOpacity
          style={[styles.tab, activeTab === 'profit' && styles.tabActive]}
          onPress={() => setActiveTab('profit')}
        >
          <Text style={[styles.tabText, activeTab === 'profit' && styles.tabTextActive]}>
            Profit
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
                    <Text style={styles.reportValue}>
                      {item.current_quantity} {item.unit}
                    </Text>
                  </View>
                  <View style={styles.reportDetails}>
                    <Text style={styles.reportDetailText}>Added: {item.total_added}</Text>
                    <Text style={styles.reportDetailText}>Sold: {item.total_sold}</Text>
                  </View>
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
                      <Text style={styles.reportValue}>${sale.total_amount.toFixed(2)}</Text>
                    </View>
                    <View style={styles.reportDetails}>
                      <Text style={styles.reportDetailText}>
                        {sale.quantity_sold} × ${sale.price.toFixed(2)}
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
                    $
                    {getTodaysSales()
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
                      <Text style={styles.reportValue}>${sale.total_amount.toFixed(2)}</Text>
                    </View>
                    <View style={styles.reportDetails}>
                      <Text style={styles.reportDetailText}>
                        {sale.quantity_sold} × ${sale.price.toFixed(2)}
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

        {activeTab === 'profit' && (
          <View>
            <Text style={styles.sectionTitle}>Profit Analysis</Text>

            <View style={styles.dateRangeContainer}>
              <Text style={styles.dateRangeTitle}>Custom Date Range</Text>
              <View style={styles.dateInputs}>
                <View style={styles.dateInputGroup}>
                  <Text style={styles.dateLabel}>Start Date</Text>
                  <TextInput
                    style={styles.dateInput}
                    placeholder="YYYY-MM-DD"
                    value={dateRange.start}
                    onChangeText={(text) => setDateRange({ ...dateRange, start: text })}
                  />
                </View>
                <View style={styles.dateInputGroup}>
                  <Text style={styles.dateLabel}>End Date</Text>
                  <TextInput
                    style={styles.dateInput}
                    placeholder="YYYY-MM-DD"
                    value={dateRange.end}
                    onChangeText={(text) => setDateRange({ ...dateRange, end: text })}
                  />
                </View>
              </View>
              <TouchableOpacity
                style={styles.filterButton}
                onPress={fetchProfitWithDateRange}
              >
                <Text style={styles.filterButtonText}>Apply Filter</Text>
              </TouchableOpacity>
            </View>

            {profitReport && (
              <View>
                <View style={styles.profitCard}>
                  <Text style={styles.profitLabel}>Total Revenue</Text>
                  <Text style={styles.profitValue}>${profitReport.total_revenue.toFixed(2)}</Text>
                </View>

                <View style={styles.profitCard}>
                  <Text style={styles.profitLabel}>Total Cost</Text>
                  <Text style={styles.profitValue}>${profitReport.total_cost.toFixed(2)}</Text>
                </View>

                <View style={[styles.profitCard, styles.profitCardHighlight]}>
                  <Text style={styles.profitLabel}>Total Profit</Text>
                  <Text style={[styles.profitValue, styles.profitValueHighlight]}>
                    ${profitReport.total_profit.toFixed(2)}
                  </Text>
                </View>

                <View style={styles.profitCard}>
                  <Text style={styles.profitLabel}>Profit Margin</Text>
                  <Text style={styles.profitValue}>{profitReport.profit_margin.toFixed(2)}%</Text>
                </View>
              </View>
            )}
          </View>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#f5f5f5',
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
  headerTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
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
  },
  reportValue: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#4CAF50',
  },
  reportDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
  },
  reportDetailText: {
    fontSize: 12,
    color: '#7f8c8d',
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
  dateRangeContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 16,
  },
  dateRangeTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 12,
  },
  dateInputs: {
    gap: 12,
  },
  dateInputGroup: {
    marginBottom: 12,
  },
  dateLabel: {
    fontSize: 12,
    color: '#7f8c8d',
    marginBottom: 4,
  },
  dateInput: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#2c3e50',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  filterButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    marginTop: 8,
  },
  filterButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  profitCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    marginBottom: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.1,
    shadowRadius: 2,
    elevation: 2,
  },
  profitCardHighlight: {
    backgroundColor: '#e8f5e9',
  },
  profitLabel: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 8,
  },
  profitValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  profitValueHighlight: {
    color: '#4CAF50',
  },
});
