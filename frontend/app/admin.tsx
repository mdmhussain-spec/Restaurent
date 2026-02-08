import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TouchableOpacity,
  TextInput,
  ActivityIndicator,
  Alert,
  Modal,
  Image,
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import * as ImagePicker from 'expo-image-picker';
import AppHeader from './components/AppHeader';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const REASON_CODES = [
  'Incorrect Quantity',
  'Duplicate Entry',
  'Refund',
];

interface DailySummaryItem {
  item_name: string;
  unit: string;
  opening_inventory: number;
  added_today: number;
  quantity_sold: number;
  sales_value: number;
  remaining_inventory: number;
}

export default function AdminScreen() {
  const [activeTab, setActiveTab] = useState('summary');
  const [inventoryTransactions, setInventoryTransactions] = useState<any[]>([]);
  const [salesTransactions, setSalesTransactions] = useState<any[]>([]);
  const [dailySummary, setDailySummary] = useState<DailySummaryItem[]>([]);
  const [totalSalesValue, setTotalSalesValue] = useState(0);
  const [summaryDate, setSummaryDate] = useState('');
  const [loading, setLoading] = useState(true);
  const [showEditModal, setShowEditModal] = useState(false);
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [selectedTransaction, setSelectedTransaction] = useState<any>(null);
  const [editData, setEditData] = useState<any>({});
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteNote, setDeleteNote] = useState('');
  const [editReason, setEditReason] = useState('');
  const [editNote, setEditNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [qrCodeImage, setQRCodeImage] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        router.replace('/');
        return;
      }

      if (activeTab === 'summary') {
        const response = await fetch(`${BACKEND_URL}/api/admin/daily-summary`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        setDailySummary(data.summary || []);
        setTotalSalesValue(data.total_sales_value || 0);
        setSummaryDate(data.date || '');
      } else if (activeTab === 'inventory') {
        const response = await fetch(`${BACKEND_URL}/api/inventory/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        setInventoryTransactions(data);
      } else if (activeTab === 'sales') {
        const response = await fetch(`${BACKEND_URL}/api/sales/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        setSalesTransactions(data);
      } else if (activeTab === 'settings') {
        await fetchQRCode();
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load data');
    } finally {
      setLoading(false);
    }
  };

  const fetchQRCode = async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/payment/qr-code`, {
        headers: { Authorization: `Bearer ${token}` },
      });

      if (response.ok) {
        const data = await response.json();
        setQRCodeImage(data.qr_code_base64);
      }
    } catch (error) {
      console.log('No QR code uploaded yet');
    }
  };

  const pickImage = async () => {
    const permissionResult = await ImagePicker.requestMediaLibraryPermissionsAsync();

    if (!permissionResult.granted) {
      Alert.alert('Permission Required', 'Please allow access to your photo library');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
      base64: true,
    });

    if (!result.canceled && result.assets[0].base64) {
      uploadQRCode(result.assets[0].base64);
    }
  };

  const uploadQRCode = async (base64Image: string) => {
    setUploading(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const response = await fetch(`${BACKEND_URL}/api/payment/qr-code`, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ qr_code_base64: base64Image }),
      });

      if (!response.ok) {
        throw new Error('Failed to upload QR code');
      }

      setQRCodeImage(base64Image);
      Alert.alert('Success', 'Payment QR code uploaded successfully');
    } catch (error) {
      console.error('Error uploading QR code:', error);
      Alert.alert('Error', 'Failed to upload QR code');
    } finally {
      setUploading(false);
    }
  };

  const handleEdit = (transaction: any) => {
    setSelectedTransaction(transaction);
    if (activeTab === 'inventory') {
      setEditData({
        quantity_added: transaction.quantity_added.toString(),
        cost_per_unit: transaction.cost_per_unit.toString(),
      });
    } else {
      setEditData({
        quantity_sold: transaction.quantity_sold.toString(),
        price: transaction.price.toString(),
      });
    }
    setEditReason('');
    setEditNote('');
    setShowEditModal(true);
  };

  const handleDelete = (transaction: any) => {
    setSelectedTransaction(transaction);
    setDeleteReason('');
    setDeleteNote('');
    setShowDeleteModal(true);
  };

  const confirmEdit = async () => {
    if (!editReason) {
      Alert.alert('Error', 'Please select a reason code');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const endpoint = activeTab === 'inventory' 
        ? '/api/admin/inventory/edit'
        : '/api/admin/sales/edit';

      const body = activeTab === 'inventory'
        ? {
            transaction_id: selectedTransaction._id,
            quantity_added: parseFloat(editData.quantity_added),
            cost_per_unit: parseFloat(editData.cost_per_unit),
            reason_code: editReason,
            reason_note: editNote,
          }
        : {
            transaction_id: selectedTransaction._id,
            quantity_sold: parseFloat(editData.quantity_sold),
            price: parseFloat(editData.price),
            reason_code: editReason,
            reason_note: editNote,
          };

      const response = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify(body),
      });

      if (!response.ok) {
        const error = await response.json();
        Alert.alert('Error', error.detail || 'Failed to edit transaction');
        return;
      }

      Alert.alert('Success', 'Transaction updated successfully');
      setShowEditModal(false);
      fetchData();
    } catch (error) {
      console.error('Error editing transaction:', error);
      Alert.alert('Error', 'Failed to edit transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const confirmDelete = async () => {
    if (!deleteReason) {
      Alert.alert('Error', 'Please select a reason code');
      return;
    }

    setSubmitting(true);
    try {
      const token = await AsyncStorage.getItem('auth_token');
      const endpoint = activeTab === 'inventory'
        ? '/api/admin/inventory/delete'
        : '/api/admin/sales/delete';

      const response = await fetch(`${BACKEND_URL}${endpoint}`, {
        method: 'DELETE',
        headers: {
          Authorization: `Bearer ${token}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          transaction_id: selectedTransaction._id,
          reason_code: deleteReason,
          reason_note: deleteNote,
        }),
      });

      if (!response.ok) {
        const error = await response.json();
        Alert.alert('Error', error.detail || 'Failed to delete transaction');
        return;
      }

      Alert.alert('Success', 'Transaction deleted successfully');
      setShowDeleteModal(false);
      fetchData();
    } catch (error) {
      console.error('Error deleting transaction:', error);
      Alert.alert('Error', 'Failed to delete transaction');
    } finally {
      setSubmitting(false);
    }
  };

  const renderSummaryTab = () => (
    <View style={styles.content}>
      <View style={styles.summaryHeader}>
        <Text style={styles.summaryTitle}>Daily Summary</Text>
        <Text style={styles.summaryDate}>{summaryDate}</Text>
      </View>

      <View style={styles.totalCard}>
        <Text style={styles.totalLabel}>Total Sales Value Today</Text>
        <Text style={styles.totalValue}>RM {totalSalesValue.toFixed(2)}</Text>
      </View>

      {dailySummary.length === 0 ? (
        <Text style={styles.emptyText}>No items in inventory</Text>
      ) : (
        <View style={styles.tableContainer}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderText, styles.colItem]}>Item</Text>
            <Text style={[styles.tableHeaderText, styles.colNum]}>Open</Text>
            <Text style={[styles.tableHeaderText, styles.colNum]}>Sold</Text>
            <Text style={[styles.tableHeaderText, styles.colNum]}>Value</Text>
            <Text style={[styles.tableHeaderText, styles.colNum]}>Rem.</Text>
          </View>
          
          {dailySummary.map((item, index) => (
            <View key={index} style={[styles.tableRow, index % 2 === 0 ? styles.tableRowEven : styles.tableRowOdd]}>
              <View style={styles.colItem}>
                <Text style={styles.itemNameText}>{item.item_name}</Text>
                <Text style={styles.unitText}>{item.unit}</Text>
              </View>
              <Text style={[styles.tableCellText, styles.colNum]}>{item.opening_inventory}</Text>
              <Text style={[styles.tableCellText, styles.colNum]}>{item.quantity_sold}</Text>
              <Text style={[styles.tableCellText, styles.colNum, styles.valueText]}>RM {item.sales_value.toFixed(0)}</Text>
              <Text style={[styles.tableCellText, styles.colNum, item.remaining_inventory < 5 ? styles.lowStock : null]}>
                {item.remaining_inventory}
              </Text>
            </View>
          ))}
        </View>
      )}

      <View style={styles.legendContainer}>
        <Text style={styles.legendTitle}>Legend:</Text>
        <Text style={styles.legendText}>Open = Opening Inventory • Sold = Qty Sold Today</Text>
        <Text style={styles.legendText}>Value = Sales Amount • Rem. = Remaining Stock</Text>
      </View>
    </View>
  );

  const renderTransactionsTab = () => {
    const transactions = activeTab === 'inventory' ? inventoryTransactions : salesTransactions;
    
    return (
      <View style={styles.content}>
        {transactions.length === 0 ? (
          <Text style={styles.emptyText}>No transactions found</Text>
        ) : (
          transactions.map((trans, index) => (
            <View key={index} style={styles.transCard}>
              <View style={styles.transHeader}>
                <Text style={styles.transItem}>{trans.item_name}</Text>
                <Text style={styles.transDate}>
                  {new Date(trans.date_time).toLocaleDateString()}
                </Text>
              </View>

              {activeTab === 'inventory' ? (
                <View style={styles.transDetails}>
                  <Text style={styles.transDetailText}>
                    Qty: {trans.quantity_added}
                  </Text>
                  <Text style={styles.transDetailText}>
                    Cost: RM {trans.cost_per_unit}
                  </Text>
                </View>
              ) : (
                <View style={styles.transDetails}>
                  <Text style={styles.transDetailText}>
                    Qty: {trans.quantity_sold}
                  </Text>
                  <Text style={styles.transDetailText}>
                    Price: RM {trans.price}
                  </Text>
                  <Text style={styles.transDetailText}>
                    Total: RM {trans.total_amount.toFixed(2)}
                  </Text>
                </View>
              )}

              <View style={styles.actions}>
                <TouchableOpacity
                  style={styles.editButton}
                  onPress={() => handleEdit(trans)}
                >
                  <Text style={styles.actionButtonText}>Edit</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.deleteButton}
                  onPress={() => handleDelete(trans)}
                >
                  <Text style={styles.actionButtonText}>Delete</Text>
                </TouchableOpacity>
              </View>
            </View>
          ))
        )}
      </View>
    );
  };

  const renderSettingsTab = () => (
    <View style={styles.content}>
      <Text style={styles.sectionTitle}>Payment QR Code</Text>
      <Text style={styles.sectionDescription}>
        Upload a QR code image that customers can scan to make payments
      </Text>

      {qrCodeImage && (
        <View style={styles.qrPreview}>
          <Text style={styles.qrPreviewLabel}>Current QR Code:</Text>
          <Image
            source={{ uri: `data:image/png;base64,${qrCodeImage}` }}
            style={styles.qrImage}
            resizeMode="contain"
          />
        </View>
      )}

      <TouchableOpacity
        style={[styles.uploadButton, uploading && styles.uploadButtonDisabled]}
        onPress={pickImage}
        disabled={uploading}
      >
        {uploading ? (
          <ActivityIndicator color="#fff" />
        ) : (
          <Text style={styles.uploadButtonText}>
            {qrCodeImage ? 'Change QR Code' : 'Upload QR Code'}
          </Text>
        )}
      </TouchableOpacity>

      <View style={styles.infoBox}>
        <Text style={styles.infoTitle}>How to use:</Text>
        <Text style={styles.infoText}>1. Upload your payment QR code image</Text>
        <Text style={styles.infoText}>
          2. When sales user records a sale, QR code is shown automatically
        </Text>
        <Text style={styles.infoText}>3. Customer scans the QR code to pay</Text>
      </View>
    </View>
  );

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
          <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
            <Text style={styles.backText}>← Back</Text>
          </TouchableOpacity>
          <Text style={styles.headerTitle}>Admin Panel</Text>
        </View>

      <View style={styles.tabs}>
        <TouchableOpacity
          style={[styles.tab, activeTab === 'summary' && styles.tabActive]}
          onPress={() => setActiveTab('summary')}
        >
          <Text style={[styles.tabText, activeTab === 'summary' && styles.tabTextActive]}>
            Summary
          </Text>
        </TouchableOpacity>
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
          style={[styles.tab, activeTab === 'settings' && styles.tabActive]}
          onPress={() => setActiveTab('settings')}
        >
          <Text style={[styles.tabText, activeTab === 'settings' && styles.tabTextActive]}>
            Settings
          </Text>
        </TouchableOpacity>
      </View>

      {activeTab === 'summary' && renderSummaryTab()}
      {(activeTab === 'inventory' || activeTab === 'sales') && renderTransactionsTab()}
      {activeTab === 'settings' && renderSettingsTab()}

      {/* Edit Modal */}
      <Modal
        visible={showEditModal}
        transparent
        animationType="slide"
        onRequestClose={() => setShowEditModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Edit Transaction</Text>

            {activeTab === 'inventory' ? (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Quantity Added</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={editData.quantity_added}
                    onChangeText={(text) => setEditData({ ...editData, quantity_added: text })}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Cost Per Unit</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={editData.cost_per_unit}
                    onChangeText={(text) => setEditData({ ...editData, cost_per_unit: text })}
                  />
                </View>
              </>
            ) : (
              <>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Quantity Sold</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={editData.quantity_sold}
                    onChangeText={(text) => setEditData({ ...editData, quantity_sold: text })}
                  />
                </View>
                <View style={styles.inputGroup}>
                  <Text style={styles.label}>Price Per Unit</Text>
                  <TextInput
                    style={styles.input}
                    keyboardType="numeric"
                    value={editData.price}
                    onChangeText={(text) => setEditData({ ...editData, price: text })}
                  />
                </View>
              </>
            )}

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Reason Code *</Text>
              {REASON_CODES.map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={[
                    styles.reasonButton,
                    editReason === reason && styles.reasonButtonActive,
                  ]}
                  onPress={() => setEditReason(reason)}
                >
                  <Text
                    style={[
                      styles.reasonButtonText,
                      editReason === reason && styles.reasonButtonTextActive,
                    ]}
                  >
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Additional Note (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                multiline
                numberOfLines={3}
                value={editNote}
                onChangeText={setEditNote}
                placeholder="Add any additional notes..."
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowEditModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.confirmButton, submitting && styles.confirmButtonDisabled]}
                onPress={confirmEdit}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>Save Changes</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* Delete Modal */}
      <Modal
        visible={showDeleteModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowDeleteModal(false)}
      >
        <View style={styles.modalOverlay}>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Delete Transaction</Text>
            <Text style={styles.warningText}>
              This action cannot be undone. Please provide a reason.
            </Text>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Reason Code *</Text>
              {REASON_CODES.map((reason) => (
                <TouchableOpacity
                  key={reason}
                  style={[
                    styles.reasonButton,
                    deleteReason === reason && styles.reasonButtonActive,
                  ]}
                  onPress={() => setDeleteReason(reason)}
                >
                  <Text
                    style={[
                      styles.reasonButtonText,
                      deleteReason === reason && styles.reasonButtonTextActive,
                    ]}
                  >
                    {reason}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <View style={styles.inputGroup}>
              <Text style={styles.label}>Additional Note (Optional)</Text>
              <TextInput
                style={[styles.input, styles.textArea]}
                multiline
                numberOfLines={3}
                value={deleteNote}
                onChangeText={setDeleteNote}
                placeholder="Add any additional notes..."
              />
            </View>

            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.cancelButton}
                onPress={() => setShowDeleteModal(false)}
              >
                <Text style={styles.cancelButtonText}>Cancel</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.deleteConfirmButton, submitting && styles.confirmButtonDisabled]}
                onPress={confirmDelete}
                disabled={submitting}
              >
                {submitting ? (
                  <ActivityIndicator color="#fff" />
                ) : (
                  <Text style={styles.confirmButtonText}>Delete</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    padding: 12,
    alignItems: 'center',
    borderBottomWidth: 2,
    borderBottomColor: 'transparent',
  },
  tabActive: {
    borderBottomColor: '#4CAF50',
  },
  tabText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#7f8c8d',
  },
  tabTextActive: {
    color: '#4CAF50',
  },
  content: {
    padding: 16,
  },
  summaryHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  summaryTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
  },
  summaryDate: {
    fontSize: 14,
    color: '#7f8c8d',
  },
  totalCard: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    padding: 20,
    marginBottom: 20,
  },
  totalLabel: {
    fontSize: 14,
    color: '#fff',
    opacity: 0.9,
    marginBottom: 4,
  },
  totalValue: {
    fontSize: 32,
    fontWeight: 'bold',
    color: '#fff',
  },
  tableContainer: {
    backgroundColor: '#fff',
    borderRadius: 12,
    overflow: 'hidden',
    marginBottom: 16,
  },
  tableHeader: {
    flexDirection: 'row',
    backgroundColor: '#2c3e50',
    paddingVertical: 12,
    paddingHorizontal: 8,
  },
  tableHeaderText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#fff',
    textAlign: 'center',
  },
  tableRow: {
    flexDirection: 'row',
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  tableRowEven: {
    backgroundColor: '#f8f9fa',
  },
  tableRowOdd: {
    backgroundColor: '#fff',
  },
  colItem: {
    flex: 2,
    paddingRight: 4,
  },
  colNum: {
    flex: 1,
    textAlign: 'center',
  },
  itemNameText: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2c3e50',
  },
  unitText: {
    fontSize: 11,
    color: '#7f8c8d',
  },
  tableCellText: {
    fontSize: 13,
    color: '#2c3e50',
  },
  valueText: {
    color: '#4CAF50',
    fontWeight: '600',
  },
  lowStock: {
    color: '#e74c3c',
    fontWeight: 'bold',
  },
  legendContainer: {
    backgroundColor: '#e8f5e9',
    borderRadius: 8,
    padding: 12,
  },
  legendTitle: {
    fontSize: 13,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 4,
  },
  legendText: {
    fontSize: 12,
    color: '#555',
  },
  emptyText: {
    textAlign: 'center',
    color: '#7f8c8d',
    fontSize: 14,
    padding: 20,
  },
  transCard: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
  },
  transHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  transItem: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
  },
  transDate: {
    fontSize: 12,
    color: '#7f8c8d',
  },
  transDetails: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: 12,
  },
  transDetailText: {
    fontSize: 13,
    color: '#7f8c8d',
  },
  actions: {
    flexDirection: 'row',
    gap: 8,
  },
  editButton: {
    flex: 1,
    backgroundColor: '#2196F3',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  deleteButton: {
    flex: 1,
    backgroundColor: '#e74c3c',
    borderRadius: 8,
    padding: 10,
    alignItems: 'center',
  },
  actionButtonText: {
    color: '#fff',
    fontSize: 14,
    fontWeight: '600',
  },
  // Settings tab styles
  sectionTitle: {
    fontSize: 20,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 8,
  },
  sectionDescription: {
    fontSize: 14,
    color: '#7f8c8d',
    marginBottom: 24,
  },
  qrPreview: {
    backgroundColor: '#fff',
    borderRadius: 12,
    padding: 20,
    alignItems: 'center',
    marginBottom: 16,
  },
  qrPreviewLabel: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 12,
  },
  qrImage: {
    width: 200,
    height: 200,
    borderRadius: 8,
  },
  uploadButton: {
    backgroundColor: '#4CAF50',
    borderRadius: 12,
    padding: 16,
    alignItems: 'center',
    marginBottom: 24,
  },
  uploadButtonDisabled: {
    backgroundColor: '#95a5a6',
  },
  uploadButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  infoBox: {
    backgroundColor: '#e8f5e9',
    borderRadius: 12,
    padding: 16,
  },
  infoTitle: {
    fontSize: 16,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 12,
  },
  infoText: {
    fontSize: 14,
    color: '#555',
    marginBottom: 8,
  },
  // Modal styles
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContent: {
    backgroundColor: '#fff',
    borderRadius: 16,
    padding: 20,
    width: '100%',
    maxWidth: 400,
  },
  modalTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#2c3e50',
    marginBottom: 16,
  },
  warningText: {
    fontSize: 14,
    color: '#e74c3c',
    marginBottom: 16,
  },
  inputGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: '#2c3e50',
    marginBottom: 8,
  },
  input: {
    backgroundColor: '#f8f9fa',
    borderRadius: 8,
    padding: 12,
    fontSize: 14,
    color: '#2c3e50',
    borderWidth: 1,
    borderColor: '#e9ecef',
  },
  textArea: {
    height: 80,
    textAlignVertical: 'top',
  },
  reasonButton: {
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#f8f9fa',
    borderWidth: 1,
    borderColor: '#e9ecef',
    marginBottom: 8,
  },
  reasonButtonActive: {
    backgroundColor: '#4CAF50',
    borderColor: '#4CAF50',
  },
  reasonButtonText: {
    fontSize: 14,
    color: '#2c3e50',
    textAlign: 'center',
  },
  reasonButtonTextActive: {
    color: '#fff',
    fontWeight: '600',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 8,
  },
  cancelButton: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#7f8c8d',
    alignItems: 'center',
  },
  cancelButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
  confirmButton: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#4CAF50',
    alignItems: 'center',
  },
  deleteConfirmButton: {
    flex: 1,
    padding: 14,
    borderRadius: 8,
    backgroundColor: '#e74c3c',
    alignItems: 'center',
  },
  confirmButtonDisabled: {
    backgroundColor: '#95a5a6',
  },
  confirmButtonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '600',
  },
});
