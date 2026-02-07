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
} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';

const BACKEND_URL = process.env.EXPO_PUBLIC_BACKEND_URL;

const REASON_CODES = [
  'Incorrect Quantity',
  'Duplicate Entry',
  'Refund',
];

export default function AdminScreen() {
  const [activeTab, setActiveTab] = useState('inventory');
  const [inventoryTransactions, setInventoryTransactions] = useState<any[]>([]);
  const [salesTransactions, setSalesTransactions] = useState<any[]>([]);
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
  const router = useRouter();

  useEffect(() => {
    fetchData();
  }, [activeTab]);

  const fetchData = async () => {
    try {
      const token = await AsyncStorage.getItem('auth_token');
      if (!token) {
        router.replace('/');
        return;
      }

      if (activeTab === 'inventory') {
        const response = await fetch(`${BACKEND_URL}/api/inventory/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        setInventoryTransactions(data);
      } else {
        const response = await fetch(`${BACKEND_URL}/api/sales/transactions`, {
          headers: { Authorization: `Bearer ${token}` },
        });
        const data = await response.json();
        setSalesTransactions(data);
      }
    } catch (error) {
      console.error('Error fetching data:', error);
      Alert.alert('Error', 'Failed to load transactions');
    } finally {
      setLoading(false);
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

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color="#4CAF50" />
      </View>
    );
  }

  const transactions = activeTab === 'inventory' ? inventoryTransactions : salesTransactions;

  return (
    <ScrollView style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backButton}>
          <Text style={styles.backText}>← Back</Text>
        </TouchableOpacity>
        <Text style={styles.headerTitle}>Admin Panel</Text>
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
                    Cost: ${trans.cost_per_unit}
                  </Text>
                </View>
              ) : (
                <View style={styles.transDetails}>
                  <Text style={styles.transDetailText}>
                    Qty: {trans.quantity_sold}
                  </Text>
                  <Text style={styles.transDetailText}>
                    Price: ${trans.price}
                  </Text>
                  <Text style={styles.transDetailText}>
                    Total: ${trans.total_amount.toFixed(2)}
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
