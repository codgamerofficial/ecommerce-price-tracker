const {
  validateUserRegistration,
  validateUserLogin,
  validateCreateAlert,
  validatePriceQuery,
  handleValidationErrors
} = require('../../src/utils/validators');

describe('Validators', () => {
  let mockReq, mockRes, mockNext;

  beforeEach(() => {
    mockReq = {
      body: {},
      query: {},
      params: {}
    };
    mockRes = {
      status: jest.fn().mockReturnThis(),
      json: jest.fn()
    };
    mockNext = jest.fn();
  });

  describe('validateUserRegistration', () => {
    it('should pass validation for valid user registration data', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'password123',
        name: 'Test User'
      };

      // Run all middlewares in the validation chain
      for (const middleware of validateUserRegistration) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();
    });

    it('should fail validation for invalid email', async () => {
      mockReq.body = {
        email: 'invalid-email',
        password: 'password123',
        name: 'Test User'
      };

      // Run validation middlewares
      for (const middleware of validateUserRegistration.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      // Run error handler
      await validateUserRegistration[validateUserRegistration.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR',
            message: 'Invalid input data'
          })
        })
      );
    });

    it('should fail validation for short password', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: '123',
        name: 'Test User'
      };

      for (const middleware of validateUserRegistration.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserRegistration[validateUserRegistration.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith(
        expect.objectContaining({
          success: false,
          error: expect.objectContaining({
            code: 'VALIDATION_ERROR'
          })
        })
      );
    });

    it('should pass validation without optional name field', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'password123'
      };

      for (const middleware of validateUserRegistration) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
    });

    it('should fail validation for name too short', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'password123',
        name: 'A'
      };

      for (const middleware of validateUserRegistration.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserRegistration[validateUserRegistration.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for name too long', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'password123',
        name: 'A'.repeat(51)
      };

      for (const middleware of validateUserRegistration.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserRegistration[validateUserRegistration.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe('validateUserLogin', () => {
    it('should pass validation for valid login data', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: 'password123'
      };

      for (const middleware of validateUserLogin) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
    });

    it('should fail validation for missing email', async () => {
      mockReq.body = {
        password: 'password123'
      };

      for (const middleware of validateUserLogin.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserLogin[validateUserLogin.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for invalid email format', async () => {
      mockReq.body = {
        email: 'not-an-email',
        password: 'password123'
      };

      for (const middleware of validateUserLogin.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserLogin[validateUserLogin.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for empty password', async () => {
      mockReq.body = {
        email: 'test@example.com',
        password: ''
      };

      for (const middleware of validateUserLogin.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserLogin[validateUserLogin.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe('validateCreateAlert', () => {
    it('should pass validation for valid alert data', async () => {
      mockReq.body = {
        productId: 'product123',
        site: 'amazon',
        targetPrice: 99.99,
        condition: 'below',
        notificationMethod: 'email'
      };

      for (const middleware of validateCreateAlert) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
    });

    it('should fail validation for missing productId', async () => {
      mockReq.body = {
        site: 'amazon',
        targetPrice: 99.99,
        condition: 'below'
      };

      for (const middleware of validateCreateAlert.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateCreateAlert[validateCreateAlert.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for invalid condition', async () => {
      mockReq.body = {
        productId: 'product123',
        site: 'amazon',
        targetPrice: 99.99,
        condition: 'invalid_condition'
      };

      for (const middleware of validateCreateAlert.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateCreateAlert[validateCreateAlert.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for non-numeric target price', async () => {
      mockReq.body = {
        productId: 'product123',
        site: 'amazon',
        targetPrice: 'not-a-number',
        condition: 'below'
      };

      for (const middleware of validateCreateAlert.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateCreateAlert[validateCreateAlert.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for invalid notification method', async () => {
      mockReq.body = {
        productId: 'product123',
        site: 'amazon',
        targetPrice: 99.99,
        condition: 'below',
        notificationMethod: 'invalid_method'
      };

      for (const middleware of validateCreateAlert.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateCreateAlert[validateCreateAlert.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should pass validation without optional notification method', async () => {
      mockReq.body = {
        productId: 'product123',
        site: 'amazon',
        targetPrice: 99.99,
        condition: 'below'
      };

      for (const middleware of validateCreateAlert) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
    });
  });

  describe('validatePriceQuery', () => {
    it('should pass validation for valid query parameters', async () => {
      mockReq.query = {
        site: 'amazon',
        category: 'electronics',
        minPrice: 10,
        maxPrice: 100,
        limit: 50,
        offset: 0
      };

      for (const middleware of validatePriceQuery) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
    });

    it('should pass validation with no query parameters', async () => {
      mockReq.query = {};

      for (const middleware of validatePriceQuery) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
    });

    it('should fail validation for invalid limit (too high)', async () => {
      mockReq.query = {
        limit: 150
      };

      for (const middleware of validatePriceQuery.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validatePriceQuery[validatePriceQuery.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for invalid limit (too low)', async () => {
      mockReq.query = {
        limit: 0
      };

      for (const middleware of validatePriceQuery.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validatePriceQuery[validatePriceQuery.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for negative offset', async () => {
      mockReq.query = {
        offset: -1
      };

      for (const middleware of validatePriceQuery.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validatePriceQuery[validatePriceQuery.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for non-numeric minPrice', async () => {
      mockReq.query = {
        minPrice: 'not-a-number'
      };

      for (const middleware of validatePriceQuery.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validatePriceQuery[validatePriceQuery.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should fail validation for non-string site', async () => {
      mockReq.query = {
        site: 123
      };

      for (const middleware of validatePriceQuery.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validatePriceQuery[validatePriceQuery.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });
  });

  describe('handleValidationErrors', () => {
    it('should call next() when no validation errors', () => {
      const mockReqNoErrors = {
        ...mockReq
      };

      // Mock validationResult to return no errors
      const originalValidationResult = require('express-validator').validationResult;
      require('express-validator').validationResult = jest.fn().mockReturnValue({
        isEmpty: () => true
      });

      handleValidationErrors(mockReqNoErrors, mockRes, mockNext);

      expect(mockNext).toHaveBeenCalled();
      expect(mockRes.status).not.toHaveBeenCalled();

      // Restore original
      require('express-validator').validationResult = originalValidationResult;
    });

    it('should return 400 error with validation details', () => {
      const mockErrors = [
        {
          param: 'email',
          msg: 'Invalid email',
          location: 'body'
        },
        {
          param: 'password',
          msg: 'Password too short',
          location: 'body'
        }
      ];

      // Mock validationResult to return errors
      const originalValidationResult = require('express-validator').validationResult;
      require('express-validator').validationResult = jest.fn().mockReturnValue({
        isEmpty: () => false,
        array: () => mockErrors
      });

      handleValidationErrors(mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
      expect(mockRes.json).toHaveBeenCalledWith({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invalid input data',
          details: mockErrors
        }
      });
      expect(mockNext).not.toHaveBeenCalled();

      // Restore original
      require('express-validator').validationResult = originalValidationResult;
    });
  });

  describe('edge cases', () => {
    it('should handle null/undefined values in validation', async () => {
      mockReq.body = null;

      for (const middleware of validateUserRegistration.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserRegistration[validateUserRegistration.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should handle empty strings in required fields', async () => {
      mockReq.body = {
        email: '',
        password: '',
        name: ''
      };

      for (const middleware of validateUserRegistration.slice(0, -1)) {
        await middleware(mockReq, mockRes, mockNext);
      }

      await validateUserRegistration[validateUserRegistration.length - 1](mockReq, mockRes, mockNext);

      expect(mockRes.status).toHaveBeenCalledWith(400);
    });

    it('should handle email normalization', async () => {
      mockReq.body = {
        email: '  TEST@EXAMPLE.COM  ',
        password: 'password123'
      };

      for (const middleware of validateUserLogin) {
        await middleware(mockReq, mockRes, mockNext);
      }

      expect(mockNext).toHaveBeenCalled();
      expect(mockReq.body.email).toBe('test@example.com');
    });
  });
});