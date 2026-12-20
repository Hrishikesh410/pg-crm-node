import { apiClient, API_ENDPOINTS } from '@/services/api';

export const propertyService = {
  async list() {
    const { data } = await apiClient.get(API_ENDPOINTS.properties.list);
    return data;
  },

  async getBedMap(params?: { propertyId?: string; floorId?: string }) {
    const { data } = await apiClient.get(API_ENDPOINTS.properties.bedMap, {
      params: {
        propertyId: params?.propertyId || undefined,
        floorId: params?.floorId || undefined,
      },
    });
    return data;
  },

  async getEmptyBeds() {
    const { data } = await apiClient.get(API_ENDPOINTS.properties.emptyBeds);
    return data;
  },

  async createProperty(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.list, payload);
    return data;
  },

  async quickSetup(payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.quickSetup, payload);
    return data;
  },

  async createFloor(propertyId: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.floors(propertyId), payload);
    return data;
  },

  async duplicateFloor(floorId: number, payload: { name: string; floorNumber: number }) {
    const { data } = await apiClient.post(
      API_ENDPOINTS.properties.duplicateFloor(floorId),
      payload
    );
    return data;
  },

  async createRoom(floorId: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.rooms(floorId), payload);
    return data;
  },

  async bulkCreateRooms(floorId: number, payload: Record<string, unknown>) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.bulkRooms(floorId), payload);
    return data;
  },

  async duplicateRoom(roomId: number, roomNumber: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.duplicateRoom(roomId), {
      roomNumber,
    });
    return data;
  },

  async updateRoomCapacity(
    roomId: number,
    payload: { sharingCapacity: number; baseRent: number; amenities: string }
  ) {
    const { data } = await apiClient.patch(API_ENDPOINTS.properties.roomCapacity(roomId), payload);
    return data;
  },

  async createBed(roomId: number, bedLabel: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.beds(roomId), { bedLabel });
    return data;
  },

  async updateBedStatus(bedId: number, payload: { status: string; reason?: string }) {
    const { data } = await apiClient.patch(API_ENDPOINTS.properties.bedStatus(bedId), payload);
    return data;
  },

  async previewCsvImport(csvContent: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.importCsvPreview, {
      csvContent,
    });
    return data;
  },

  async commitCsvImport(csvContent: string) {
    const { data } = await apiClient.post(API_ENDPOINTS.properties.importCsvCommit, {
      csvContent,
    });
    return data;
  },
};
