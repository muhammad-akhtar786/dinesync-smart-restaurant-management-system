import { Repository } from 'typeorm';
import { Table } from './entities/table.entity';
import { QrService } from './qr.service';
import { TableService } from './table.service';

describe('TableService QR token lifecycle', () => {
  let service: TableService;
  let tableRepository: jest.Mocked<
    Pick<Repository<Table>, 'findOne' | 'save'>
  >;
  let qrService: jest.Mocked<
    Pick<
      QrService,
      | 'verifyToken'
      | 'generateToken'
      | 'generateQrUrl'
      | 'generateQrCodeDataUrl'
    >
  >;

  const table = {
    id: 'table-1',
    restaurantId: 'restaurant-1',
    tableNumber: '1',
    status: 'active',
    qrToken: 'current-token',
    qrTokenCreatedAt: new Date(),
  } as Table;

  beforeEach(() => {
    table.qrToken = 'current-token';
    table.qrTokenCreatedAt = new Date();
    tableRepository = {
      findOne: jest.fn(),
      save: jest.fn(),
    };
    qrService = {
      verifyToken: jest.fn(),
      generateToken: jest.fn().mockReturnValue('rotated-token'),
      generateQrUrl: jest.fn().mockReturnValue('https://example.test/qr'),
      generateQrCodeDataUrl: jest.fn().mockResolvedValue('data:image/png;base64,'),
    };
    service = new TableService(
      tableRepository as unknown as Repository<Table>,
      qrService as unknown as QrService,
    );
  });

  it('accepts only the current signed token for the token’s restaurant', async () => {
    tableRepository.findOne.mockResolvedValue(table);
    qrService.verifyToken.mockReturnValue({
      tableId: table.id,
      restaurantId: table.restaurantId,
      timestamp: new Date().toISOString(),
    });

    await expect(service.verifyQrToken('current-token')).resolves.toBe(table);

    table.qrToken = 'rotated-token';
    await expect(service.verifyQrToken('current-token')).resolves.toBeNull();

    table.qrToken = 'current-token';
    qrService.verifyToken.mockReturnValue({
      tableId: table.id,
      restaurantId: 'another-restaurant',
      timestamp: new Date().toISOString(),
    });
    await expect(service.verifyQrToken('current-token')).resolves.toBeNull();
  });

  it('rotates a table token and invalidates the previously issued value', async () => {
    tableRepository.findOne.mockResolvedValue(table);
    tableRepository.save.mockImplementation(async (value) => value as Table);
    qrService.generateQrCodeDataUrl.mockResolvedValue(
      'data:image/png;base64,qr',
    );

    await service.regenerateQrCode(table.id, table.restaurantId);

    expect(qrService.generateToken).toHaveBeenCalledWith(
      table.id,
      table.restaurantId,
    );
    expect(table.qrToken).toBe('rotated-token');
    expect(table.qrTokenCreatedAt).toBeInstanceOf(Date);
    expect(tableRepository.save).toHaveBeenCalledWith(table);
  });
});
