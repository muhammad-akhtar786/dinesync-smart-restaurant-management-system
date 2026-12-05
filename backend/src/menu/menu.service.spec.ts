import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { CACHE_MANAGER } from '@nestjs/cache-manager';
import { MenuService } from './menu.service';
import { MenuCategory } from './entities/menu-category.entity';
import { MenuItem } from './entities/menu-item.entity';
import { MenuItemPhoto } from './entities/menu-item-photo.entity';
import { ModifierGroup } from './entities/modifier-group.entity';
import { ModifierOption } from './entities/modifier-option.entity';
import { MenuItemModifierGroup } from './entities/menu-item-modifier.entity';

describe('MenuService', () => {
  let service: MenuService;

  beforeEach(async () => {
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        MenuService,
        {
          provide: CACHE_MANAGER,
          useValue: {
            get: jest.fn(),
            set: jest.fn(),
            del: jest.fn(),
          },
        },
        {
          provide: getRepositoryToken(MenuCategory),
          useValue: {},
        },
        {
          provide: getRepositoryToken(MenuItem),
          useValue: {},
        },
        {
          provide: getRepositoryToken(MenuItemPhoto),
          useValue: {},
        },
        {
          provide: getRepositoryToken(ModifierGroup),
          useValue: {},
        },
        {
          provide: getRepositoryToken(ModifierOption),
          useValue: {},
        },
        {
          provide: getRepositoryToken(MenuItemModifierGroup),
          useValue: {},
        },
      ],
    }).compile();

    service = module.get<MenuService>(MenuService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
});
